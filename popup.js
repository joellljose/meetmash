// popup.js - MeetMash UI Controller

// Active UI DOM references
const tabs = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');
const btnToggleCapture = document.getElementById('btn-toggle-capture');
const btnCaptureText = document.getElementById('btn-capture-text');
const captureBtnIcon = document.getElementById('capture-btn-icon');
const warningCaptionsDisabled = document.getElementById('warning-captions-disabled');
const statLinesCount = document.getElementById('stat-lines-count');
const statWordsCount = document.getElementById('stat-words-count');
const btnSummarizeNow = document.getElementById('btn-summarize-now');
const btnTriggerEmptyInsights = document.getElementById('btn-trigger-empty-insights');
const btnRetryInsights = document.getElementById('btn-retry-insights');
const selectAiModel = document.getElementById('select-ai-model');
const inputCustomKey = document.getElementById('input-custom-key');
const btnToggleKeyVisibility = document.getElementById('btn-toggle-key-visibility');
const btnSaveAdvanced = document.getElementById('btn-save-advanced');
const statusPulseDot = document.getElementById('status-pulse-dot');
const statusTextLabel = document.getElementById('status-text-label');
const transcriptContainer = document.getElementById('transcript-container');
const transcriptEmptyState = document.getElementById('transcript-empty-state');
const btnClearTranscript = document.getElementById('btn-clear-transcript');

// AI Insights states references
const aiInsightsLoading = document.getElementById('ai-insights-loading');
const aiInsightsError = document.getElementById('ai-insights-error');
const aiInsightsEmptyState = document.getElementById('ai-insights-empty-state');
const aiInsightsResults = document.getElementById('ai-insights-results');
const aiLoadingStatusText = document.getElementById('ai-loading-status-text');
const aiErrorTextMessage = document.getElementById('ai-error-text-message');
const aiSummaryContent = document.getElementById('ai-summary-content');
const aiTasksContainer = document.getElementById('ai-tasks-container');
const aiTopicsContainer = document.getElementById('ai-topics-container');
const actionItemsCountBadge = document.getElementById('action-items-count-badge');

// Export references
const btnExportMarkdown = document.getElementById('btn-export-markdown');
const btnCopySummary = document.getElementById('btn-copy-summary');

// UI Rotation Messages during AI Generation
const LOADER_MESSAGES = [
  'Establishing connection to Gemini...',
  'Compiling recorded speech blocks...',
  'Analyzing dialogue syntax & key topics...',
  'Locating explicit homework instructions...',
  'Extracting active action items & assignees...',
  'Synthesizing professional executive summary...',
  'Structuring priority check-lists...'
];
let loaderInterval = null;

// Page Load Initialization
document.addEventListener('DOMContentLoaded', () => {
  setupTabs();
  loadSettings();
  queryState();
  
  // Start polling state from background to maintain real-time updates while popup is open
  setInterval(queryState, 1000);

  // Setup Event Listeners
  btnToggleCapture.addEventListener('click', toggleCapture);
  btnSummarizeNow.addEventListener('click', triggerSummarization);
  btnTriggerEmptyInsights.addEventListener('click', triggerSummarization);
  btnRetryInsights.addEventListener('click', triggerSummarization);
  btnSaveAdvanced.addEventListener('click', saveSettings);
  btnToggleKeyVisibility.addEventListener('click', toggleKeyVisibility);
  btnClearTranscript.addEventListener('click', clearMeetingTranscript);
  btnExportMarkdown.addEventListener('click', exportSummaryMarkdown);
  btnCopySummary.addEventListener('click', copySummaryToClipboard);
});

// Setup tab-navigation listeners
function setupTabs() {
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-tab');
      
      // Update Tab Buttons
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      // Update Panel Contents
      tabContents.forEach(content => {
        content.classList.remove('active');
        if (content.id === target) {
          content.classList.add('active');
        }
      });
      
      // Auto-scroll transcript container on click
      if (target === 'tab-content-transcript') {
        scrollToBottom(transcriptContainer);
      }
    });
  });
}

// Show/Hide password field for API key input
function toggleKeyVisibility() {
  const type = inputCustomKey.getAttribute('type') === 'password' ? 'text' : 'password';
  inputCustomKey.setAttribute('type', type);
}

// Save options in chrome.storage.local
function saveSettings() {
  const key = inputCustomKey.value.trim();
  const model = selectAiModel.value;

  chrome.storage.local.set({
    meetmash_custom_api_key: key,
    meetmash_selected_model: model
  }, () => {
    // Elegant temporary button animation feedback
    const originalText = btnSaveAdvanced.textContent;
    btnSaveAdvanced.textContent = 'Settings Saved successfully!';
    btnSaveAdvanced.style.background = 'linear-gradient(90deg, var(--color-emerald) 0%, #059669 100%)';
    
    setTimeout(() => {
      btnSaveAdvanced.textContent = originalText;
      btnSaveAdvanced.style.background = '';
    }, 2000);
  });
}

// Load choices from chrome.storage.local
function loadSettings() {
  chrome.storage.local.get(['meetmash_custom_api_key', 'meetmash_selected_model'], (result) => {
    if (result.meetmash_custom_api_key) {
      inputCustomKey.value = result.meetmash_custom_api_key;
    }
    if (result.meetmash_selected_model) {
      selectAiModel.value = result.meetmash_selected_model;
    }
  });
}

// Send active query state command to background
function queryState() {
  chrome.runtime.sendMessage({ action: 'GET_STATE' }, (response) => {
    if (chrome.runtime.lastError || !response) {
      console.warn('[MeetMash] Could not get state from background.');
      return;
    }
    renderState(response);
  });
}

// Command background worker to flip recording state
function toggleCapture() {
  chrome.runtime.sendMessage({ action: 'GET_STATE' }, (response) => {
    if (chrome.runtime.lastError || !response) return;

    const action = response.isCapturing ? 'STOP_RECORDING' : 'START_RECORDING';
    
    // Smooth loading button state
    btnCaptureText.textContent = action === 'START_RECORDING' ? 'Activating...' : 'Stopping...';
    
    chrome.runtime.sendMessage({ action }, (res) => {
      queryState();
    });
  });
}

// Clear ongoing dialogue transcript
function clearMeetingTranscript() {
  if (confirm('Are you sure you want to clear the entire meeting transcript? This will also clear any saved AI summary.')) {
    chrome.storage.local.set({
      meetmash_transcript: [],
      meetmash_summary: null
    }, () => {
      chrome.runtime.sendMessage({ action: 'START_RECORDING' }, () => {
        // Toggle capturing off after resetting
        chrome.runtime.sendMessage({ action: 'STOP_RECORDING' }, () => {
          queryState();
        });
      });
    });
  }
}

// Command background worker to begin AI Summarization
function triggerSummarization() {
  // Navigate to AI Insights Tab
  const insightsTabBtn = document.getElementById('tab-btn-insights');
  if (insightsTabBtn) insightsTabBtn.click();

  chrome.runtime.sendMessage({ action: 'SUMMARIZE_MEETING' }, (response) => {
    queryState();
  });
}

// Render overall runtime values and states to popup interface
function renderState(state) {
  // 1. Update Capture Button Look
  if (state.isCapturing) {
    btnToggleCapture.classList.add('active');
    btnCaptureText.textContent = 'Stop Capturing';
    captureBtnIcon.innerHTML = '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"></rect>';
    
    // Status Dot Pulse
    statusPulseDot.className = 'status-dot capturing';
    statusTextLabel.textContent = 'Recording';
  } else {
    btnToggleCapture.classList.remove('active');
    btnCaptureText.textContent = 'Start Capturing';
    captureBtnIcon.innerHTML = '<circle cx="12" cy="12" r="10"></circle><polygon points="10 8 16 12 10 16 10 8" fill="currentColor"></polygon>';
    
    // Status Dot Pulse
    statusPulseDot.className = 'status-dot idle';
    statusTextLabel.textContent = 'Idle';
  }

  // 2. Closed Captions Warning
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].url && tabs[0].url.includes('meet.google.com')) {
      chrome.tabs.sendMessage(tabs[0].id, { action: 'GET_STATUS' }, (res) => {
        if (chrome.runtime.lastError || !res) {
          warningCaptionsDisabled.style.display = 'none';
          return;
        }
        
        if (state.isCapturing && !res.captionsActive) {
          warningCaptionsDisabled.style.display = 'flex';
        } else {
          warningCaptionsDisabled.style.display = 'none';
        }
      });
    } else {
      warningCaptionsDisabled.style.display = 'none';
    }
  });

  // 3. Update Statistics
  const fullTranscript = state.fullTranscript || [];
  statLinesCount.textContent = fullTranscript.length;
  
  const wordCount = fullTranscript.reduce((acc, line) => {
    return acc + (line.text ? line.text.split(/\s+/).filter(Boolean).length : 0);
  }, 0);
  statWordsCount.textContent = wordCount;

  // 4. Render Live Chat/Transcript log
  renderTranscript(fullTranscript);

  // 5. Render AI Insights states
  renderAIInsights(state);
}

// Helper to auto-scroll scroll containers as text rolls in
let userHasScrolledTranscript = false;

transcriptContainer.addEventListener('scroll', () => {
  const threshold = 15;
  const isAtBottom = transcriptContainer.scrollHeight - transcriptContainer.scrollTop - transcriptContainer.clientHeight < threshold;
  userHasScrolledTranscript = !isAtBottom;
});

function scrollToBottom(el) {
  el.scrollTop = el.scrollHeight;
}

// Render speech lines into bubble dialogs
function renderTranscript(lines) {
  if (lines.length === 0) {
    transcriptEmptyState.style.display = 'flex';
    // Remove existing bubbles
    const existingBubbles = transcriptContainer.querySelectorAll('.speech-bubble');
    existingBubbles.forEach(b => b.remove());
    return;
  }

  transcriptEmptyState.style.display = 'none';

  // Extract all existing elements to make minor updates instead of full DOM rebuilds
  const currentBubbles = transcriptContainer.querySelectorAll('.speech-bubble');
  
  lines.forEach((line, idx) => {
    const bubbleId = `bubble_${idx}`;
    let bubble = document.getElementById(bubbleId);
    
    const timeStr = new Date(line.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    // Check if it's the user's speak dialog
    const isSelf = line.speaker.toLowerCase() === 'you' || line.speaker.toLowerCase() === 'me';
    
    // If bubble doesn't exist, create it
    if (!bubble) {
      bubble = document.createElement('div');
      bubble.id = bubbleId;
      bubble.className = `speech-bubble ${isSelf ? 'self-bubble' : ''}`;
      
      const meta = document.createElement('div');
      meta.className = 'bubble-meta';
      
      const speakerEl = document.createElement('span');
      speakerEl.className = 'bubble-speaker';
      speakerEl.textContent = line.speaker;
      
      const timeEl = document.createElement('span');
      timeEl.className = 'bubble-time';
      timeEl.textContent = timeStr;
      
      meta.appendChild(speakerEl);
      meta.appendChild(timeEl);
      
      const textEl = document.createElement('div');
      textEl.className = 'bubble-text';
      textEl.textContent = line.text;
      
      bubble.appendChild(meta);
      bubble.appendChild(textEl);
      
      transcriptContainer.appendChild(bubble);
    } else {
      // If it exists, update text if it's currently changing (last line active element)
      const textEl = bubble.querySelector('.bubble-text');
      if (textEl && textEl.textContent !== line.text) {
        textEl.textContent = line.text;
      }
    }

    // Tag active live lines with cyan borders
    const isActive = idx >= (lines.length - (transcriptContainer.querySelectorAll('.active-bubble').length || 1));
    if (idx === lines.length - 1 && !line.finalized) {
      bubble.classList.add('active-bubble');
    } else {
      bubble.classList.remove('active-bubble');
    }
  });

  // Clean obsolete bubbles
  for (let i = lines.length; i < currentBubbles.length + lines.length; i++) {
    const ob = document.getElementById(`bubble_${i}`);
    if (ob) ob.remove();
  }

  // Auto scroll if user hasn't actively scrolled up
  if (!userHasScrolledTranscript) {
    scrollToBottom(transcriptContainer);
  }
}

// Coordinate AI Insights tab visuals
function renderAIInsights(state) {
  // Reset all sub-displays
  aiInsightsLoading.style.display = 'none';
  aiInsightsError.style.display = 'none';
  aiInsightsEmptyState.style.display = 'none';
  aiInsightsResults.style.display = 'none';

  if (loaderInterval) {
    clearInterval(loaderInterval);
    loaderInterval = null;
  }

  // Check state
  if (state.summaryState === 'loading') {
    aiInsightsLoading.style.display = 'flex';
    statusPulseDot.className = 'status-dot summarizing';
    statusTextLabel.textContent = 'Analyzing...';
    
    // Cycle rotating cosmic status messages
    let msgIdx = 0;
    aiLoadingStatusText.textContent = LOADER_MESSAGES[0];
    loaderInterval = setInterval(() => {
      msgIdx = (msgIdx + 1) % LOADER_MESSAGES.length;
      aiLoadingStatusText.textContent = LOADER_MESSAGES[msgIdx];
    }, 2500);
  } 
  
  else if (state.summaryState === 'error') {
    aiInsightsError.style.display = 'block';
    aiErrorTextMessage.textContent = state.summaryError || 'An unexpected error occurred during summarization.';
  } 
  
  else if (state.summaryState === 'success' && state.summary) {
    aiInsightsResults.style.display = 'flex';
    populateAIContent(state.summary);
  } 
  
  else {
    // Idle / Empty state
    aiInsightsEmptyState.style.display = 'flex';
    
    // Disable summarize triggers if transcript is empty
    const disableSummarize = state.fullTranscript && state.fullTranscript.length === 0;
    btnSummarizeNow.disabled = disableSummarize;
    btnTriggerEmptyInsights.disabled = disableSummarize;
    
    if (disableSummarize) {
      btnSummarizeNow.title = 'Please record some dialogue first.';
      btnTriggerEmptyInsights.title = 'Please record some dialogue first.';
    } else {
      btnSummarizeNow.removeAttribute('title');
      btnTriggerEmptyInsights.removeAttribute('title');
    }
  }
}

// Populate successfully generated AI details into DOM
function populateAIContent(summaryData) {
  // 1. Executive Summary
  aiSummaryContent.textContent = summaryData.summary;

  // 2. Action Items Checklist
  aiTasksContainer.innerHTML = '';
  const tasks = summaryData.tasks || [];
  
  actionItemsCountBadge.textContent = tasks.length;
  
  if (tasks.length === 0) {
    aiTasksContainer.innerHTML = '<p class="input-help">No action items or homework identified in this meeting.</p>';
  } else {
    tasks.forEach((task) => {
      const item = document.createElement('div');
      item.className = `checklist-item ${task.completed ? 'checked-item' : ''}`;
      
      const checkboxWrapper = document.createElement('div');
      checkboxWrapper.className = 'custom-checkbox-wrapper';
      
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'custom-checkbox';
      checkbox.checked = task.completed;
      
      // Update checkmark state on storage
      checkbox.addEventListener('change', () => {
        task.completed = checkbox.checked;
        if (checkbox.checked) {
          item.classList.add('checked-item');
        } else {
          item.classList.remove('checked-item');
        }
        updateTaskCompletionInStorage(task.id, checkbox.checked);
      });
      
      checkboxWrapper.appendChild(checkbox);
      
      const details = document.createElement('div');
      details.className = 'checklist-details';
      
      const taskText = document.createElement('span');
      taskText.className = 'checklist-task-text';
      taskText.textContent = task.task;
      
      const badges = document.createElement('div');
      badges.className = 'checklist-badges-row';
      
      // Priority Pill Badge
      const priorityPill = document.createElement('span');
      priorityPill.className = `badge-pill priority-${task.priority.toLowerCase()}`;
      priorityPill.textContent = task.priority;
      
      // Assignee Pill Badge
      const assigneePill = document.createElement('span');
      assigneePill.className = 'badge-pill assignee-pill';
      assigneePill.textContent = `Assignee: ${task.assignee}`;
      
      badges.appendChild(priorityPill);
      badges.appendChild(assigneePill);
      
      // Due Date Pill if active
      if (task.due_date && task.due_date.trim().length > 0) {
        const datePill = document.createElement('span');
        datePill.className = 'badge-pill date-pill';
        datePill.innerHTML = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg> ${task.due_date}`;
        badges.appendChild(datePill);
      }
      
      details.appendChild(taskText);
      details.appendChild(badges);
      
      item.appendChild(checkboxWrapper);
      item.appendChild(details);
      
      aiTasksContainer.appendChild(item);
    });
  }

  // 3. Topics Discussed (Accordion)
  aiTopicsContainer.innerHTML = '';
  const topics = summaryData.topics || [];
  
  if (topics.length === 0) {
    aiTopicsContainer.innerHTML = '<p class="input-help">No key topics categorized.</p>';
  } else {
    topics.forEach((topic, idx) => {
      const tItem = document.createElement('div');
      tItem.className = 'topic-item';
      
      const header = document.createElement('div');
      header.className = 'topic-header';
      
      const title = document.createElement('span');
      title.className = 'topic-title-text';
      title.textContent = topic.title;
      
      const chevron = document.createElement('span');
      chevron.className = 'topic-chevron';
      chevron.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>';
      
      header.appendChild(title);
      header.appendChild(chevron);
      
      const body = document.createElement('div');
      body.className = 'topic-body';
      
      const desc = document.createElement('p');
      desc.className = 'topic-desc-text';
      desc.textContent = topic.description;
      
      body.appendChild(desc);
      tItem.appendChild(header);
      tItem.appendChild(body);
      
      // Slide open toggling interaction
      header.addEventListener('click', () => {
        const isOpen = tItem.classList.contains('open');
        
        // Close all other items for a clean accordion collapse
        document.querySelectorAll('.topic-item').forEach(el => {
          el.classList.remove('open');
          el.querySelector('.topic-body').style.maxHeight = '0';
        });

        if (!isOpen) {
          tItem.classList.add('open');
          // Set max height dynamically based on description size
          body.style.maxHeight = body.scrollHeight + 'px';
        }
      });

      aiTopicsContainer.appendChild(tItem);
    });
  }
}

// Update task completion boolean inside local storage
function updateTaskCompletionInStorage(taskId, isCompleted) {
  chrome.storage.local.get(['meetmash_summary'], (result) => {
    if (result.meetmash_summary && result.meetmash_summary.tasks) {
      const updatedTasks = result.meetmash_summary.tasks.map(task => {
        if (task.id === taskId) {
          return { ...task, completed: isCompleted };
        }
        return task;
      });

      const updatedSummary = {
        ...result.meetmash_summary,
        tasks: updatedTasks
      };

      chrome.storage.local.set({ meetmash_summary: updatedSummary });
    }
  });
}

// Format analysis data into premium Markdown string
function generateMarkdownOutput(summaryData, transcript) {
  const dateStr = new Date().toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  
  let md = `# MeetMash AI Meeting Insights\n`;
  md += `*Generated on **${dateStr}** at **${timeStr}***\n\n`;
  md += `## 📝 Executive Summary\n${summaryData.summary}\n\n`;
  
  md += `## 🎯 Homework & Action Items\n`;
  if (summaryData.tasks && summaryData.tasks.length > 0) {
    summaryData.tasks.forEach(task => {
      const checkbox = task.completed ? '[x]' : '[ ]';
      const dateText = task.due_date ? ` (Due: ${task.due_date})` : '';
      md += `- ${checkbox} **${task.task}**\n  - *Assignee:* ${task.assignee}\n  - *Priority:* ${task.priority}${dateText}\n`;
    });
  } else {
    md += `*No actionable items identified.*\n`;
  }
  md += `\n`;

  md += `## 💡 Key Topics Discussed\n`;
  if (summaryData.topics && summaryData.topics.length > 0) {
    summaryData.topics.forEach(topic => {
      md += `### 🔸 ${topic.title}\n${topic.description}\n\n`;
    });
  } else {
    md += `*No structural key topics categorized.*\n`;
  }

  md += `## 💬 Raw Meeting Transcript\n`;
  if (transcript && transcript.length > 0) {
    transcript.forEach(line => {
      const t = new Date(line.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      md += `\`[${t}]\` **${line.speaker}**: ${line.text}  \n`;
    });
  } else {
    md += `*No transcript logs available.*\n`;
  }

  return md;
}

// Export insights and action items as Markdown (.md) downloads
function exportSummaryMarkdown() {
  chrome.storage.local.get(['meetmash_summary', 'meetmash_transcript'], (result) => {
    if (!result.meetmash_summary) return;

    const markdownText = generateMarkdownOutput(result.meetmash_summary, result.meetmash_transcript || []);
    
    // Create direct dynamic download link
    const blob = new Blob([markdownText], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `MeetMash_Summary_${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  });
}

// Copy Markdown summary and tasks directly to system clipboard
function copySummaryToClipboard() {
  chrome.storage.local.get(['meetmash_summary', 'meetmash_transcript'], (result) => {
    if (!result.meetmash_summary) return;

    const markdownText = generateMarkdownOutput(result.meetmash_summary, result.meetmash_transcript || []);
    
    navigator.clipboard.writeText(markdownText).then(() => {
      const originalText = btnCopySummary.textContent;
      btnCopySummary.textContent = 'Copied to Clipboard!';
      btnCopySummary.style.background = 'rgba(16, 185, 129, 0.15)';
      btnCopySummary.style.color = 'var(--color-emerald)';
      
      setTimeout(() => {
        btnCopySummary.textContent = originalText;
        btnCopySummary.style.background = '';
        btnCopySummary.style.color = '';
      }, 2000);
    }).catch(err => {
      console.error('Clipboard copy failed:', err);
    });
  });
}
