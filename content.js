// content.js - MeetMash Google Meet Captions Scraper

let isCapturing = false;
let observer = null;
let containerCheckInterval = null;

// Map of active caption DOM elements to their parsed text and metadata
// Key: DOM Element, Value: { speaker, text, timestamp }
const activeBlocks = new Map();

// Known class names for Google Meet captions (subject to changes, handled via robust fallbacks)
const BLOCK_CLASSES = ['.nMcdL', '.ygicle', '.VbkSUe', '.NWpY1d', '.bj4p3b', '.K4fXCd'];
const SPEAKER_CLASSES = ['.zs7s8d', '.yjS8md', '.gV33Kf', '.jeT56e', '.K4fXCd', '.z387W'];
const TEXT_CLASSES = ['.iTTPOb', '.Xb111e', '.T4WS2b', '.bh44bd', '.MzWkdf', '.YS5SGe'];

// Initialize listener for messages from background/popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('[MeetMash] Received message:', request);

  if (request.action === 'START_CAPTURE') {
    startCapture();
    sendResponse({ success: true, isCapturing: true, captionsActive: isCaptionsButtonActive() });
  } else if (request.action === 'STOP_CAPTURE') {
    stopCapture();
    sendResponse({ success: true, isCapturing: false });
  } else if (request.action === 'GET_STATUS') {
    sendResponse({ 
      isCapturing: isCapturing, 
      captionsActive: isCaptionsButtonActive() 
    });
  }
  return true;
});

// Check if the native Google Meet captions button is active (meaning captions are turned on)
function isCaptionsButtonActive() {
  // Query for caption toggle buttons using various aria labels and attributes
  const captionButtons = document.querySelectorAll(
    '[aria-label*="captions" i], [aria-label*="subtitles" i], [data-tooltip*="captions" i], [data-tooltip*="subtitles" i]'
  );
  
  for (const btn of captionButtons) {
    // Check if the button indicates that captions are currently ON
    const ariaPressed = btn.getAttribute('aria-pressed');
    const ariaLabel = btn.getAttribute('aria-label') || '';
    const tooltip = btn.getAttribute('data-tooltip') || '';
    
    if (ariaPressed === 'true') return true;
    if (ariaLabel.toLowerCase().includes('turn off') || tooltip.toLowerCase().includes('turn off')) return true;
  }
  
  // Secondary check: is there a captions container visible in the DOM?
  const container = findCaptionsContainer();
  return !!(container && container.offsetHeight > 0);
}

// Automatically attempt to turn on captions if they are off
function ensureCaptionsEnabled() {
  if (isCaptionsButtonActive()) {
    console.log('[MeetMash] Captions are already enabled.');
    return true;
  }

  console.log('[MeetMash] Captions are off. Attempting to enable captions...');
  
  // 1. Try to find the captions button and click it
  const captionButtons = document.querySelectorAll(
    '[aria-label*="captions" i], [aria-label*="subtitles" i], [data-tooltip*="captions" i], [data-tooltip*="subtitles" i]'
  );
  
  for (const btn of captionButtons) {
    const ariaLabel = btn.getAttribute('aria-label') || '';
    const tooltip = btn.getAttribute('data-tooltip') || '';
    if (ariaLabel.toLowerCase().includes('turn on') || tooltip.toLowerCase().includes('turn on')) {
      btn.click();
      console.log('[MeetMash] Clicked captions button.');
      return true;
    }
  }

  // 2. Fallback: Simulating pressing the 'c' hotkey (Google Meet's shortcut for captions)
  console.log('[MeetMash] Captions button not clicked. Sending "c" keystroke fallback.');
  const event = new KeyboardEvent('keydown', {
    key: 'c',
    code: 'KeyC',
    keyCode: 67,
    which: 67,
    bubbles: true,
    cancelable: true
  });
  document.dispatchEvent(event);
  return false;
}

// Locate the captions container in the Google Meet DOM using robust hierarchical heuristics
function findCaptionsContainer() {
  // Heuristic 1: Semantic ARIA container
  let container = document.querySelector('[role="region"][aria-label*="Captions" i], [aria-live="polite"]');
  if (container) return container;

  // Heuristic 2: Known container structures or classes
  for (const cls of BLOCK_CLASSES) {
    const block = document.querySelector(cls);
    if (block) {
      // The parent/grandparent of a caption block is usually the captions container
      return block.parentElement;
    }
  }

  // Heuristic 3: Check for elements sitting inside the viewport's lower portion that have lots of spans
  const divs = Array.from(document.querySelectorAll('div'));
  for (const div of divs) {
    const rect = div.getBoundingClientRect();
    // Captions container is usually in the bottom half of the screen, wide, and relatively tall
    if (
      rect.bottom > window.innerHeight * 0.6 &&
      rect.width > window.innerWidth * 0.5 &&
      div.querySelector('span') &&
      (div.className.includes('caption') || div.getAttribute('aria-live'))
    ) {
      return div;
    }
  }

  return null;
}

// Start the capture process
function startCapture() {
  if (isCapturing) return;
  isCapturing = true;
  console.log('[MeetMash] Starting caption capture...');

  // Ensure captions are enabled in Google Meet
  ensureCaptionsEnabled();

  // Setup periodic polling to find/observe the captions container
  if (containerCheckInterval) clearInterval(containerCheckInterval);
  
  containerCheckInterval = setInterval(() => {
    if (!isCapturing) return;
    
    const container = findCaptionsContainer();
    if (container && !observer) {
      console.log('[MeetMash] Captions container found. Setting up MutationObserver...', container);
      setupObserver(container);
    }
  }, 1000);
}

// Stop the capture process
function stopCapture() {
  if (!isCapturing) return;
  isCapturing = false;
  console.log('[MeetMash] Stopping caption capture...');

  if (containerCheckInterval) {
    clearInterval(containerCheckInterval);
    containerCheckInterval = null;
  }

  if (observer) {
    observer.disconnect();
    observer = null;
  }

  // Finalize all active blocks in our map when stopping
  finalizeAllActiveBlocks();
}

// Set up the MutationObserver on the captions container
function setupObserver(container) {
  observer = new MutationObserver((mutations) => {
    if (!isCapturing) return;

    // 1. Query all caption blocks inside the container
    let blocks = [];
    BLOCK_CLASSES.forEach(cls => {
      blocks = blocks.concat(Array.from(container.querySelectorAll(cls)));
    });
    
    // Remove duplicates
    blocks = Array.from(new Set(blocks));

    // Fallback: If no explicit block classes match, search for direct child divs that have text
    if (blocks.length === 0) {
      blocks = Array.from(container.children).filter(child => {
        return child.tagName === 'DIV' && child.textContent && child.textContent.trim().length > 0;
      });
    }

    // Set of active elements currently in the DOM
    const currentElements = new Set(blocks);

    // 2. Process all current blocks
    blocks.forEach(block => {
      const parsed = parseCaptionBlock(block);
      if (!parsed.text) return; // Skip if no text detected

      if (!activeBlocks.has(block)) {
        // New block added to DOM
        console.log(`[MeetMash] New speech block from [${parsed.speaker}]: "${parsed.text}"`);
        activeBlocks.set(block, {
          speaker: parsed.speaker,
          text: parsed.text,
          timestamp: Date.now()
        });
      } else {
        // Existing block updated in DOM
        const prev = activeBlocks.get(block);
        if (prev.text !== parsed.text) {
          activeBlocks.set(block, {
            ...prev,
            text: parsed.text
          });
        }
      }
    });

    // 3. Finalize blocks that have been removed from the DOM
    for (const [blockEl, data] of activeBlocks.entries()) {
      if (!currentElements.has(blockEl) || !document.body.contains(blockEl)) {
        console.log(`[MeetMash] Speech finalized from [${data.speaker}]: "${data.text}"`);
        // Notify background that a line is finalized
        chrome.runtime.sendMessage({
          action: 'FINAL_LINE',
          line: data
        });
        activeBlocks.delete(blockEl);
      }
    }

    // 4. Send the live, active transcript to background for real-time popup display
    const liveLines = Array.from(activeBlocks.values());
    chrome.runtime.sendMessage({
      action: 'LIVE_TRANSCRIPT_UPDATE',
      liveLines: liveLines
    });
  });

  // Observe all child updates and character modifications within the container
  observer.observe(container, {
    childList: true,
    subtree: true,
    characterData: true,
    characterDataOldValue: true
  });
}

// Parse a single caption block into { speaker, text } using semantic fallbacks
function parseCaptionBlock(block) {
  let speaker = '';
  let text = '';

  // 1. Try to find the speaker's name
  for (const cls of SPEAKER_CLASSES) {
    const el = block.querySelector(cls);
    if (el && el.textContent) {
      speaker = el.textContent.trim();
      break;
    }
  }

  // Fallback: Heuristic search for speaker (usually first small text block next to an image avatar)
  if (!speaker) {
    const avatar = block.querySelector('img');
    if (avatar && avatar.nextElementSibling) {
      speaker = avatar.nextElementSibling.textContent.trim();
    } else {
      const firstDiv = block.querySelector('div, span');
      if (firstDiv && firstDiv.textContent && firstDiv.textContent.trim().length < 40) {
        speaker = firstDiv.textContent.trim();
      }
    }
  }

  // Default if no speaker found
  if (!speaker || speaker.length === 0) {
    speaker = 'Speaker';
  }

  // Remove trailing colon or whitespace often appended to speaker labels
  if (speaker.endsWith(':')) {
    speaker = speaker.slice(0, -1).trim();
  }

  // 2. Try to find the speech text
  for (const cls of TEXT_CLASSES) {
    const el = block.querySelector(cls);
    if (el && el.textContent) {
      text = el.textContent.trim();
      break;
    }
  }

  // Fallback: If no explicit text class, extract spans or clean text
  if (!text) {
    const spans = block.querySelectorAll('span');
    if (spans.length > 0) {
      const texts = Array.from(spans)
        .map(s => s.textContent.trim())
        .filter(t => t !== speaker && t.length > 0);
      text = texts.join(' ');
    } else {
      let fullText = block.textContent || '';
      if (speaker && fullText.startsWith(speaker)) {
        fullText = fullText.slice(speaker.length);
      }
      text = fullText.trim();
    }
  }

  // Secondary cleanup: remove speaker name prefix from text if present
  if (speaker && text.startsWith(speaker)) {
    text = text.slice(speaker.length).replace(/^:\s*/, '').trim();
  }

  return { speaker, text };
}

// Finalize all active blocks currently held in memory
function finalizeAllActiveBlocks() {
  for (const [blockEl, data] of activeBlocks.entries()) {
    if (data.text) {
      chrome.runtime.sendMessage({
        action: 'FINAL_LINE',
        line: data
      });
    }
    activeBlocks.delete(blockEl);
  }
  
  // Clear live display in popup
  chrome.runtime.sendMessage({
    action: 'LIVE_TRANSCRIPT_UPDATE',
    liveLines: []
  });
}
