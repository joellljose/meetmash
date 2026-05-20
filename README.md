# MeetMash 🚀

MeetMash is an ultra-premium, AI-powered Chrome extension designed specifically for Google Meet. It captures live closed captions, statefully deduplicates dialogue in real-time, and leverages the Gemini API to compile professional executive summaries, categorize key topics, and extract actionable homework and action item checklists.

---

## ✨ Features

- 🎙️ **Real-Time Capturing**: Seamlessly reads active Google Meet captions from the DOM.
- 🔄 **Stateful De-duplication**: Tracks speaker element lifecycles using a MutationObserver to ensure transcripts remain perfectly clean with zero repetition.
- 🧠 **AI-Powered Diagnostics**: Integrates with the Gemini API to analyze meetings.
- 📝 **Interactive Checklists**: Creates a beautiful, dynamic task list inside the popup UI. Mark tasks as completed, and their state persists in local storage.
- 🏷️ **Metadata Extraction**: Highlights assignee names, priority levels (High, Medium, Low), and mentioned deadlines.
- 📥 **Export to Markdown**: Instantly copy results to the clipboard or download a formatted `.md` file containing meeting summaries, checklists, and raw timestamps.
- 🔮 **Premium Aesthetics**: Features a modern, glowing space-themed dark layout with glassmorphic cards and dynamic micro-animations.

---

## 🛠️ Installation Guide

To run MeetMash locally in developer mode:

1. Clone this repository to your local machine:
   ```bash
   git clone https://github.com/YOUR_USERNAME/meetmash.git
   ```
2. Open Google Chrome and navigate to the Extensions page: `chrome://extensions/`.
3. Toggle on **Developer mode** in the top-right corner.
4. Click **Load unpacked** in the top-left corner.
5. Select the cloned `meetmash` folder.
6. The extension is now successfully loaded! Pin the MeetMash logo to your extensions bar.

---

## 🔑 Setup & Configuration

1. Locate the `background.js` file in the project.
2. Replace `"YOUR_GEMINI_API_KEY_HERE"` with your actual **Gemini API Key** from [Google AI Studio](https://aistudio.google.com/):
   ```javascript
   const EMBEDDED_GEMINI_API_KEY = "AIzaSy...";
   ```
3. Alternatively, users can enter a custom API key under **Advanced Configurations** inside the extension popup UI. This key is stored securely in their local browser storage (`chrome.storage.local`).

---

## 🧩 How It Works (Technical Overview)

1. **Content Script (`content.js`)**: Observes mutations inside the Google Meet captions wrapper (`div[aria-live="polite"]` or similar). It maps active caption elements, captures updating text, and triggers message dispatches when a speech segment is finished (finalized).
2. **Background Worker (`background.js`)**: Keeps active meeting state in memory and handles storage synchronization. It makes direct fetch requests to the Gemini API (`https://generativelanguage.googleapis.com`) using structured JSON response configurations.
3. **Popup Manager (`popup.html`/`popup.js`)**: Handles tab layouts, processes loading animations, renders the live chat logs, displays checklist grids, and handles file formatting for export options.

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
