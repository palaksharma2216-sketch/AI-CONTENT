// public/script.js - Content studio logic
// The browser only calls our own /api routes. No API keys are stored here.

const $ = (selector) => document.querySelector(selector);

const form = $('#contentForm');
const topicInput = $('#topic');
const audienceInput = $('#audience');
const formatGrid = $('#formatGrid');
const toneGrid = $('#toneGrid');
const generateBtn = $('#generateBtn');
const formMessage = $('#formMessage');
const loading = $('#loading');
const emptyState = $('#emptyState');
const editor = $('#editor');
const outputTitle = $('#outputTitle');
const outputBody = $('#outputBody');
const copyBtn = $('#copyBtn');
const clearBtn = $('#clearBtn');
const sampleBadge = $('#sampleBadge');
const modeBadge = $('#modeBadge');

// ================= HELPERS =================
function toast(text, type = 'error') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = text;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function showFormMessage(text, type = 'error') {
  formMessage.textContent = text;
  formMessage.className = `message ${type}`;
  formMessage.hidden = false;
}

function hideFormMessage() {
  formMessage.hidden = true;
  formMessage.textContent = '';
}

// Shows one of: empty state, loading or editor
function showPanel(panel) {
  emptyState.hidden = panel !== 'empty';
  loading.hidden = panel !== 'loading';
  editor.hidden = panel !== 'editor';
}

function setGenerating(isGenerating) {
  generateBtn.disabled = isGenerating;
  generateBtn.querySelector('.btn-text').textContent = isGenerating ? 'Generating...' : '✨ Generate Content';
  generateBtn.querySelector('.spinner').hidden = !isGenerating;
}

function getChecked(name) {
  const input = document.querySelector(`input[name="${name}"]:checked`);
  return input ? input.value : '';
}

// ================= LOAD OPTIONS FROM THE SERVER =================
function renderOptions(container, name, items, defaultValue) {
  container.innerHTML = items
    .map(
      (item) => `
      <label class="option">
        <input type="radio" name="${name}" value="${item.value}" ${item.value === defaultValue ? 'checked' : ''} />
        <span>${item.label}</span>
      </label>`
    )
    .join('');
}

async function loadStatus() {
  try {
    const response = await fetch('/api/status');
    const data = await response.json();

    renderOptions(formatGrid, 'format', data.formats, data.formats[0].value);
    renderOptions(toneGrid, 'tone', data.tones, 'friendly');

    if (data.mode === 'demo') {
      modeBadge.textContent = 'DEMO MODE';
      modeBadge.className = 'mode-badge demo';
    } else {
      modeBadge.textContent = `LIVE · ${data.provider.toUpperCase()}`;
      modeBadge.className = 'mode-badge live';
    }
  } catch {
    modeBadge.textContent = 'Server offline';
    showFormMessage('Cannot reach the server. Make sure it is running.', 'error');
  }
}

// ================= GENERATE =================
async function handleGenerate(event) {
  event.preventDefault();
  hideFormMessage();

  const topic = topicInput.value.trim();
  const audience = audienceInput.value.trim();
  const format = getChecked('format');
  const tone = getChecked('tone');

  // Client-side checks for quick feedback (the server validates again)
  if (topic.length < 3) return showFormMessage('Please enter a topic of at least 3 characters.');
  if (audience.length < 3) return showFormMessage('Please enter a target audience of at least 3 characters.');
  if (!format) return showFormMessage('Please choose a content format.');
  if (!tone) return showFormMessage('Please choose a tone.');

  setGenerating(true);
  showPanel('loading');
  sampleBadge.hidden = true;

  try {
    const response = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, audience, format, tone }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.success) {
      const text = data.errors ? data.errors.join(' • ') : data.message;
      throw new Error(text || `Request failed (${response.status})`);
    }

    outputTitle.value = data.title;
    outputBody.value = data.body;
    showPanel('editor');

    if (data.mode === 'demo') {
      sampleBadge.hidden = false;
      showFormMessage(data.message, 'info');
    } else {
      showFormMessage(data.message, 'success');
    }
  } catch (err) {
    showPanel('empty');
    showFormMessage(err.message, 'error');
  } finally {
    setGenerating(false);
  }
}

// ================= COPY / CLEAR =================
async function copyContent() {
  const text = `${outputTitle.value}\n\n${outputBody.value}`.trim();
  if (!text) return;

  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Fallback for browsers that block the Clipboard API
    const helper = document.createElement('textarea');
    helper.value = text;
    document.body.appendChild(helper);
    helper.select();
    document.execCommand('copy');
    helper.remove();
  }

  const original = copyBtn.textContent;
  copyBtn.textContent = 'Copied!';
  copyBtn.classList.add('copied');
  setTimeout(() => {
    copyBtn.textContent = original;
    copyBtn.classList.remove('copied');
  }, 1800);
  toast('Content copied to clipboard', 'success');
}

function clearOutput() {
  outputTitle.value = '';
  outputBody.value = '';
  sampleBadge.hidden = true;
  hideFormMessage();
  showPanel('empty');
}

// ================= EVENTS =================
form.addEventListener('submit', handleGenerate);
copyBtn.addEventListener('click', copyContent);
clearBtn.addEventListener('click', clearOutput);

// ================= START =================
showPanel('empty');
loadStatus();