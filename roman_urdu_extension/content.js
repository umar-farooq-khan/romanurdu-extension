let isListening = false;
let recognition = null;
let currentTranscript = '';
let targetElement = null;
let overlay = null;

function getLastFocusedElement() {
  const el = document.activeElement;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) {
    return el;
  }
  return null;
}

function insertTextAtCursor(el, text) {
  if (!el) return;
  el.focus();

  if (el.isContentEditable) {
    const sel = window.getSelection();
    if (sel.rangeCount) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(document.createTextNode(text));
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      el.textContent += text;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const before = el.value.substring(0, start);
    const after = el.value.substring(end);
    el.value = before + text + after;
    el.selectionStart = el.selectionEnd = start + text.length;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function showOverlay(status, text) {
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'roman-urdu-overlay';
    overlay.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: #1a1a2e;
      color: white;
      border-radius: 16px;
      padding: 14px 18px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 14px;
      z-index: 999999;
      max-width: 320px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.3);
      transition: opacity 0.2s;
      display: flex;
      align-items: center;
      gap: 10px;
    `;
    document.body.appendChild(overlay);
  }

  const icons = { listening: '🔴', processing: '⏳', done: '✅', error: '❌' };
  overlay.innerHTML = `<span style="font-size:18px">${icons[status] || '💬'}</span><span>${text}</span>`;
  overlay.style.opacity = '1';
  overlay.style.display = 'flex';

  if (status === 'done' || status === 'error') {
    setTimeout(() => {
      if (overlay) overlay.style.display = 'none';
    }, 2500);
  }
}

function hideOverlay() {
  if (overlay) overlay.style.display = 'none';
}

async function convertToRomanUrdu(text, apiKey) {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + apiKey,
      'HTTP-Referer': window.location.href,
      'X-Title': 'Roman Urdu Voice Extension'
    },
    body: JSON.stringify({
      model: 'openrouter/auto',
      messages: [{
        role: 'user',
        content: 'Convert this Urdu/Hindi text to Roman Urdu (exactly as Pakistani Urdu speakers type on WhatsApp). Output ONLY the Roman Urdu, nothing else.\n\nText: ' + text
      }],
      temperature: 0.1,
      max_tokens: 500
    })
  });

  const data = await response.json();
  if (data.error) throw new Error(data.error.message);
  return data.choices?.[0]?.message?.content?.trim() || '';
}

function startListening(apiKey) {
  targetElement = getLastFocusedElement();

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    showOverlay('error', 'Speech recognition support nahi hai. Chrome use karein.');
    return;
  }

  recognition = new SR();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'hi-IN';
  currentTranscript = '';
  isListening = true;

  recognition.onresult = (e) => {
    let interim = '', final = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) final += t;
      else interim += t;
    }
    if (final) currentTranscript += final;
    showOverlay('listening', '🎤 Sun raha hoon: ' + (currentTranscript + interim).slice(-40));
  };

  recognition.onerror = (e) => {
    stopListening(apiKey);
    showOverlay('error', 'Error: ' + e.error);
  };

  recognition.onend = () => {
    if (isListening) recognition.start();
  };

  recognition.start();
  showOverlay('listening', '🎤 Sun raha hoon… (Stop dabao rokne ke liye)');
  chrome.runtime.sendMessage({ type: 'LISTENING_STARTED' });
}

async function stopListening(apiKey) {
  isListening = false;
  if (recognition) { try { recognition.stop(); } catch(e){} recognition = null; }
  chrome.runtime.sendMessage({ type: 'LISTENING_STOPPED' });

  const text = currentTranscript.trim();
  if (!text) { hideOverlay(); return; }

  showOverlay('processing', 'Roman Urdu mein convert ho raha hai…');

  try {
    const romanUrdu = await convertToRomanUrdu(text, apiKey);
    if (targetElement) {
      insertTextAtCursor(targetElement, romanUrdu);
      showOverlay('done', '✅ Text type ho gaya!');
    } else {
      showOverlay('done', romanUrdu);
    }
  } catch (e) {
    showOverlay('error', 'Error: ' + e.message);
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'START_LISTENING') startListening(msg.apiKey);
  if (msg.type === 'STOP_LISTENING') stopListening(msg.apiKey);
});
