const micBtn = document.getElementById('micBtn');
const micLabel = document.getElementById('micLabel');
const apiKeyInput = document.getElementById('apiKey');
const saveBtn = document.getElementById('saveBtn');
const savedMsg = document.getElementById('savedMsg');

let isRecording = false;

// Load saved key
chrome.storage.local.get(['apiKey'], (result) => {
  if (result.apiKey) apiKeyInput.value = result.apiKey;
});

// Save key
saveBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (!key) return;
  chrome.storage.local.set({ apiKey: key }, () => {
    savedMsg.style.display = 'block';
    setTimeout(() => { savedMsg.style.display = 'none'; }, 2000);
  });
});

// Listen for state changes from content script
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'LISTENING_STARTED') {
    isRecording = true;
    micBtn.classList.add('recording');
    micBtn.firstChild.textContent = '⏹️ ';
    micLabel.textContent = 'Rok do';
  }
  if (msg.type === 'LISTENING_STOPPED') {
    isRecording = false;
    micBtn.classList.remove('recording');
    micBtn.firstChild.textContent = '🎤 ';
    micLabel.textContent = 'Bolo';
  }
});

micBtn.addEventListener('click', async () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    alert('Pehle OpenRouter API key daalen aur Save karein!');
    return;
  }

  // Save key automatically on click
  chrome.storage.local.set({ apiKey: key });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!isRecording) {
    chrome.tabs.sendMessage(tab.id, { type: 'START_LISTENING', apiKey: key });
    isRecording = true;
    micBtn.classList.add('recording');
    micBtn.firstChild.textContent = '⏹️ ';
    micLabel.textContent = 'Rok do';
  } else {
    chrome.tabs.sendMessage(tab.id, { type: 'STOP_LISTENING', apiKey: key });
    isRecording = false;
    micBtn.classList.remove('recording');
    micBtn.firstChild.textContent = '🎤 ';
    micLabel.textContent = 'Bolo';
  }
});
