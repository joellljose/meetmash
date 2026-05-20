// background.js - MeetMash Background Service Worker

const EMBEDDED_GEMINI_API_KEY = "YOUR_GEMINI_API_KEY_HERE";

// Active meeting state
let state = {
  isCapturing: false,
  finalizedTranscript: [],
  activeTranscript: [],
  summaryState: 'idle', // 'idle' | 'loading' | 'success' | 'error'
  summaryError: null,
  summary: null
};

// Initialize background state by loading from storage if available
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['meetmash_state', 'meetmash_transcript', 'meetmash_summary'], (result) => {
    if (result.meetmash_state) {
      state.isCapturing = result.meetmash_state.isCapturing || false;
      state.summaryState = result.meetmash_state.summaryState || 'idle';
    }
    if (result.meetmash_transcript) {
      state.finalizedTranscript = result.meetmash_transcript;
    }
    if (result.meetmash_summary) {
      state.summary = result.meetmash_summary;
    }
    saveStateToStorage();
  });
});

// Save current runtime state to chrome.storage.local
function saveStateToStorage() {
  chrome.storage.local.set({
    meetmash_state: {
      isCapturing: state.isCapturing,
      summaryState: state.summaryState,
      summaryError: state.summaryError
    },
    meetmash_transcript: state.finalizedTranscript,
    meetmash_summary: state.summary
  });
}

// Helper to get Gemini API Key (Custom override or Embedded default)
async function getApiKey() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['meetmash_custom_api_key'], (result) => {
      if (result.meetmash_custom_api_key && result.meetmash_custom_api_key.trim().length > 0) {
        resolve(result.meetmash_custom_api_key.trim());
      } else {
        resolve(EMBEDDED_GEMINI_API_KEY);
      }
    });
  });
}

// Helper to get selected model
async function getSelectedModel() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['meetmash_selected_model'], (result) => {
      resolve(result.meetmash_selected_model || 'gemini-2.5-flash');
    });
  });
}

// Broadcast state update to any listening extension popup
function broadcastStateUpdate() {
  chrome.runtime.sendMessage({
    action: 'STATE_UPDATE',
    state: {
      ...state,
      // Concatenate finalized and current live lines for UI display
      fullTranscript: [...state.finalizedTranscript, ...state.activeTranscript]
    }
  }).catch(() => {
    // Ignore error when popup is closed (no active listeners)
  });
}

// Receive messages from content script or popup UI
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('[MeetMash Background] Received message:', request.action);

  if (request.action === 'FINAL_LINE') {
    // Append a completed, finalized speech line
    state.finalizedTranscript.push(request.line);
    saveStateToStorage();
    broadcastStateUpdate();
  } 
  
  else if (request.action === 'LIVE_TRANSCRIPT_UPDATE') {
    // Update live, active lines which are currently being spoken
    state.activeTranscript = request.liveLines || [];
    broadcastStateUpdate();
  } 
  
  else if (request.action === 'START_RECORDING') {
    // Reset transcripts and prepare for a fresh capture session
    state.finalizedTranscript = [];
    state.activeTranscript = [];
    state.isCapturing = true;
    state.summaryState = 'idle';
    state.summary = null;
    state.summaryError = null;
    saveStateToStorage();
    broadcastStateUpdate();
    
    // Command the active tab to start capturing
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'START_CAPTURE' }).catch(err => {
          console.warn('[MeetMash] Could not signal content script to start capture:', err);
        });
      }
    });
    sendResponse({ success: true });
  } 
  
  else if (request.action === 'STOP_RECORDING') {
    state.isCapturing = false;
    state.activeTranscript = [];
    saveStateToStorage();
    broadcastStateUpdate();
    
    // Command the active tab to stop capturing
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'STOP_CAPTURE' }).catch(err => {
          console.warn('[MeetMash] Could not signal content script to stop capture:', err);
        });
      }
    });
    sendResponse({ success: true });
  } 
  
  else if (request.action === 'GET_STATE') {
    sendResponse({
      ...state,
      fullTranscript: [...state.finalizedTranscript, ...state.activeTranscript]
    });
  } 
  
  else if (request.action === 'SUMMARIZE_MEETING') {
    // Trigger Gemini AI meeting analysis
    runAIAnalysis();
    sendResponse({ success: true });
  }
  
  return true;
});

// Call Gemini API and process the transcript
async function runAIAnalysis() {
  if (state.finalizedTranscript.length === 0) {
    state.summaryState = 'error';
    state.summaryError = 'Cannot summarize: No transcript has been recorded yet. Please capture some dialogue first.';
    saveStateToStorage();
    broadcastStateUpdate();
    return;
  }

  state.summaryState = 'loading';
  state.summaryError = null;
  saveStateToStorage();
  broadcastStateUpdate();

  try {
    const apiKey = await getApiKey();
    const model = await getSelectedModel();
    
    // Format full transcript into a readable dialog structure
    const formattedTranscript = state.finalizedTranscript
      .map(line => {
        const timeStr = new Date(line.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        return `[${timeStr}] ${line.speaker}: ${line.text}`;
      })
      .join('\n');

    console.log('[MeetMash Background] Formatting transcript for Gemini...');
    
    const prompt = `You are an elite executive assistant and AI meeting analyst. Your task is to analyze the following Google Meet transcript and extract:
1. An executive summary (3-4 concise, professional sentences summarizing the meeting's main purpose, key discussion points, and overall outcomes).
2. Key topics discussed (a list of core topics, each with a brief 1-2 sentence description of what was decided or discussed).
3. A checklist of actionable tasks/action items/homework. For each task, extract:
   - "task": Clear, specific, action-oriented description of the task.
   - "assignee": The name of the person assigned to this task. If not explicitly assigned, use "Unassigned" or "Everyone" as appropriate.
   - "priority": "High" (critical path or homework/tasks explicitly ordered by the meeting host or host instructions), "Medium" (important but not urgent), or "Low" (optional follow-up).
   - "due_date": Any specific deadline mentioned. If none is mentioned, leave it empty "".

Format the response strictly as a JSON object with this exact structure:
{
  "summary": "Executive summary text...",
  "topics": [
    { "title": "Topic Title", "description": "Topic description..." }
  ],
  "tasks": [
    { "task": "Task description...", "assignee": "Name", "priority": "High|Medium|Low", "due_date": "Date if any" }
  ]
}

DO NOT include any markdown formatting, backticks (\`\`\`json), or text before/after the JSON. Output only the pure, valid JSON string.

Here is the meeting transcript:
${formattedTranscript}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: prompt
              }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: "application/json"
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini API Error (HTTP ${response.status}): ${errText}`);
    }

    const resJson = await response.json();
    
    if (!resJson.candidates || resJson.candidates.length === 0) {
      throw new Error('Gemini API returned an empty response. Please verify the API key and try again.');
    }

    let resultText = resJson.candidates[0].content.parts[0].text.trim();
    
    // Robust cleanup to strip markdown code blocks if the LLM wrapped it
    if (resultText.startsWith('```')) {
      resultText = resultText
        .replace(/^```(?:json)?\n?/, '')
        .replace(/\n?```$/, '')
        .trim();
    }

    console.log('[MeetMash Background] AI analysis successfully completed.');
    
    const summaryData = JSON.parse(resultText);
    
    // Add default completion state to tasks for popup interactive checklist
    if (summaryData.tasks && Array.isArray(summaryData.tasks)) {
      summaryData.tasks = summaryData.tasks.map((task, idx) => ({
        id: `task_${Date.now()}_${idx}`,
        ...task,
        completed: false
      }));
    }

    state.summary = summaryData;
    state.summaryState = 'success';
    state.summaryError = null;
    saveStateToStorage();
    broadcastStateUpdate();

  } catch (error) {
    console.error('[MeetMash Background] AI Summarization failed:', error);
    state.summaryState = 'error';
    state.summaryError = error.message || 'An unexpected error occurred during summarization.';
    saveStateToStorage();
    broadcastStateUpdate();
  }
}
