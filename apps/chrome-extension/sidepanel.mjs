import {
  inspectPage,
  observeControls,
  readPageText,
  applyDraftFill,
  isSupportedPage,
} from './inspect.mjs';

const COORDINATOR_ORIGIN = 'http://127.0.0.1:4317';

const connPill = document.getElementById('connPill');
const connectBox = document.getElementById('connectBox');
const tokenInput = document.getElementById('tokenInput');
const connectBtn = document.getElementById('connectBtn');
const statusEl = document.getElementById('status');
const summaryEl = document.getElementById('summary');
const chatLog = document.getElementById('chatLog');
const attachControls = document.getElementById('attachControls');
const attachText = document.getElementById('attachText');
const controlsBadge = document.getElementById('controlsBadge');
const textBadge = document.getElementById('textBadge');
const promptInput = document.getElementById('promptInput');
const sendBtn = document.getElementById('sendBtn');
const stopBtn = document.getElementById('stopBtn');
const toolButtons = ['inspect', 'highlight', 'readText', 'clear'].map(id => document.getElementById(id));

// Memory-only state (never persisted to localStorage or chrome.storage).
let coordinatorToken = '';
let connectedModel = '';
let activeAbort = null;
let lastSnapshot = null; // { tabId, origin, snapshotId, controls }
let lastPageText = null; // { tabId, origin, text }

function setStatus(msg) {
  statusEl.textContent = msg;
}

function setConnected(online, label = 'Offline') {
  connPill.textContent = online ? label : 'Offline';
  connPill.className = `pill ${online ? 'online' : 'offline'}`;
}

function renderCounts(counts) {
  const fragment = document.createDocumentFragment();
  for (const [key, label] of Object.entries({ links: 'Links', buttons: 'Buttons', inputs: 'Input controls', other: 'Other' })) {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = String(counts[key]);
    fragment.append(dt, dd);
  }
  summaryEl.replaceChildren(fragment);
  summaryEl.hidden = false;
}

function addMessage(role, text, meta = '') {
  const box = document.createElement('div');
  box.className = `msg ${role}`;
  const p = document.createElement('p');
  p.textContent = text;
  box.append(p);
  if (meta) {
    const span = document.createElement('span');
    span.className = 'meta';
    span.textContent = meta;
    box.append(span);
  }
  chatLog.append(box);
  chatLog.scrollTop = chatLog.scrollHeight;
  return box;
}

function addDraftCard(container, { tabContext, actions }) {
  const card = document.createElement('div');
  card.className = 'draft-card';

  const title = document.createElement('h3');
  title.textContent = 'Proposed action(s) — review before approving';
  card.append(title);

  const list = document.createElement('ul');
  for (const act of actions) {
    const li = document.createElement('li');
    if (act.type === 'fill') {
      li.textContent = `Fill #${act.elementId} ${act.label} → "${act.value}"`;
    } else if (act.type === 'open_tab') {
      li.textContent = `Open tab → ${act.url}`;
    } else if (act.type === 'close_tab') {
      li.textContent = 'Close the current active tab';
    }
    list.append(li);
  }
  card.append(list);

  const btnRow = document.createElement('div');
  btnRow.className = 'draft-actions';

  const approveBtn = document.createElement('button');
  approveBtn.type = 'button';
  approveBtn.className = 'approve';
  approveBtn.textContent = actions.some(a => a.type === 'fill') ? 'Approve & Apply' : 'Approve';

  const rejectBtn = document.createElement('button');
  rejectBtn.type = 'button';
  rejectBtn.className = 'subtle';
  rejectBtn.textContent = 'Reject';

  approveBtn.addEventListener('click', async () => {
    approveBtn.disabled = true;
    rejectBtn.disabled = true;
    const summary = [];

    try {
      const fills = actions.filter(a => a.type === 'fill');
      if (fills.length) {
        if (!tabContext) {
          addMessage('error', 'No active snapshot for form fill. Click Highlight # first.');
        } else {
          const [{ result }] = await chrome.scripting.executeScript({
            target: { tabId: tabContext.tabId },
            func: applyDraftFill,
            args: [{ snapshotId: tabContext.snapshotId, origin: tabContext.origin, fills }],
            world: 'ISOLATED',
          });
          if (!result?.ok) {
            addMessage('error', result?.error || 'Could not apply draft fill. Click Highlight # again.');
          } else {
            summary.push(`filled ${result.filled.length} field(s)`);
            if (result.skipped?.length) {
              addMessage('assistant', `Skipped ${result.skipped.length} field(s) for safety or missing options.`);
            }
          }
        }
      }

      for (const act of actions) {
        if (act.type === 'open_tab') {
          await chrome.tabs.create({ url: act.url, active: true });
          summary.push(`opened ${act.url}`);
        }
      }

      if (actions.some(a => a.type === 'close_tab')) {
        const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (Number.isInteger(active?.id)) {
          await chrome.tabs.remove(active.id);
          summary.push('closed active tab');
        }
      }

      title.textContent = summary.length
        ? `Done: ${summary.join(', ')} (never auto-submitted).`
        : 'Nothing was applied.';
    } catch {
      addMessage('error', 'Chrome blocked an action. Click the M toolbar icon on the target tab and try again.');
    }
  });

  rejectBtn.addEventListener('click', () => {
    approveBtn.disabled = true;
    rejectBtn.disabled = true;
    title.textContent = 'Rejected — nothing was changed.';
  });

  btnRow.append(approveBtn, rejectBtn);
  card.append(btnRow);
  container.append(card);
  chatLog.scrollTop = chatLog.scrollHeight;
}

async function getAuthorizedTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!Number.isInteger(tab?.id)) {
    return { error: 'No active tab found.' };
  }
  if (!tab.url) {
    return { error: 'Click the M toolbar icon on this tab to allow access.' };
  }
  if (!isSupportedPage(tab.url)) {
    return { error: 'Internal browser and Chrome Web Store pages are not supported.' };
  }
  return { tab };
}

async function runTabTool(mode) {
  toolButtons.forEach(b => { b.disabled = true; });
  if (mode !== 'clear') summaryEl.hidden = true;
  setStatus('Checking this tab…');
  try {
    const { tab, error } = await getAuthorizedTab();
    if (error) {
      setStatus(error);
      return;
    }

    if (mode === 'clear') {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: inspectPage,
        args: ['clear'],
        world: 'ISOLATED',
      });
      setStatus('Highlights cleared.');
      return;
    }

    if (mode === 'inspect') {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: inspectPage,
        args: ['inspect'],
        world: 'ISOLATED',
      });
      if (!result?.ok) { setStatus(result?.error || 'Could not inspect tab.'); return; }
      renderCounts(result.counts);
      setStatus('Visible controls counted in this tab.');
      return;
    }

    if (mode === 'highlight') {
      const snapshotId = `snap_${Date.now()}`;
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: observeControls,
        args: [snapshotId, true],
        world: 'ISOLATED',
      });
      if (!result?.ok) { setStatus(result?.error || 'Could not observe controls.'); return; }
      lastSnapshot = { tabId: tab.id, origin: result.origin, snapshotId: result.snapshotId, controls: result.controls };
      controlsBadge.textContent = `(${result.controls.length})`;
      attachControls.checked = true;
      setStatus(`${result.controls.length} controls numbered for 10s. Ready to attach to chat.`);
      return;
    }

    if (mode === 'readText') {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: readPageText,
        args: [3500],
        world: 'ISOLATED',
      });
      if (!result?.ok) { setStatus(result?.error || 'Could not read page text.'); return; }
      lastPageText = { tabId: tab.id, origin: result.origin, text: result.text };
      textBadge.textContent = `(${result.text.length}c)`;
      attachText.checked = true;
      setStatus(`Captured ${result.text.length} chars of visible text (untrusted data).`);
    }
  } catch {
    setStatus('Chrome denied tab access. Click the M toolbar icon on this tab again.');
  } finally {
    toolButtons.forEach(b => { b.disabled = false; });
  }
}

async function connectCoordinator() {
  const token = tokenInput.value.trim();
  if (!token) {
    setStatus('Paste the token printed by packages/daemon/server.mjs first.');
    return;
  }
  connectBtn.disabled = true;
  try {
    const res = await fetch(`${COORDINATOR_ORIGIN}/v1/health`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      setConnected(false);
      addMessage('error', `Coordinator rejected connection (${data.reason || res.status}).`);
      return;
    }
    coordinatorToken = token;
    connectedModel = `${data.backend}:${data.model}`;
    setConnected(true, data.backend === 'fake' ? 'Fake OK' : data.model.slice(0, 14));
    connectBox.open = false;
    setStatus(data.ready ? `Connected to ${connectedModel}` : `Connected, but model ${data.model} is not ready.`);
    addMessage('assistant', `Connected to local coordinator (${connectedModel}).`);
  } catch (err) {
    setConnected(false);
    addMessage('error', `Could not reach http://127.0.0.1:4317 (${err?.message || 'network error'}). Restart packages/daemon/server.mjs and reload the extension.`);
  } finally {
    connectBtn.disabled = false;
  }
}

async function sendChat() {
  const prompt = promptInput.value.trim();
  if (!prompt) return;
  if (!coordinatorToken) {
    connectBox.open = true;
    addMessage('error', 'Connect to the local coordinator first (paste token above).');
    return;
  }

  addMessage('user', prompt);
  promptInput.value = '';
  sendBtn.disabled = true;
  stopBtn.disabled = false;

  const controller = new AbortController();
  activeAbort = controller;

  const payload = { prompt };
  if (attachControls.checked && lastSnapshot) {
    payload.snapshotId = lastSnapshot.snapshotId;
    payload.origin = lastSnapshot.origin;
    payload.controls = lastSnapshot.controls;
  }
  if (attachText.checked && lastPageText) {
    payload.origin = payload.origin || lastPageText.origin;
    payload.pageText = lastPageText.text;
  }

  try {
    const res = await fetch(`${COORDINATOR_ORIGIN}/v1/chat`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${coordinatorToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      addMessage('error', `Request failed: ${data.reason || res.status}`);
      return;
    }

    const totalMs = typeof data.metrics?.totalMs === 'number' ? `${Math.round(data.metrics.totalMs)} ms` : '';
    const loadMs = typeof data.metrics?.modelLoadMs === 'number' && data.metrics.modelLoadMs > 0
      ? ` · load ${Math.round(data.metrics.modelLoadMs)} ms`
      : '';
    const rejectedNote = data.rejectedCount ? ` · blocked ${data.rejectedCount} unsafe action(s)` : '';
    const msgEl = addMessage('assistant', data.reply || '(empty response)', `${data.model} · ${totalMs}${loadMs}${rejectedNote}`);

    if (Array.isArray(data.actions) && data.actions.length) {
      const tabContext = lastSnapshot && data.snapshotId === lastSnapshot.snapshotId
        ? { tabId: lastSnapshot.tabId, origin: lastSnapshot.origin, snapshotId: lastSnapshot.snapshotId }
        : null;
      addDraftCard(msgEl, { tabContext, actions: data.actions });
    }
  } catch (err) {
    if (err?.name === 'AbortError') {
      addMessage('assistant', 'Stopped.');
    } else {
      addMessage('error', 'Lost connection to local coordinator.');
    }
  } finally {
    if (activeAbort === controller) activeAbort = null;
    sendBtn.disabled = false;
    stopBtn.disabled = true;
  }
}

document.getElementById('inspect').addEventListener('click', () => runTabTool('inspect'));
document.getElementById('highlight').addEventListener('click', () => runTabTool('highlight'));
document.getElementById('readText').addEventListener('click', () => runTabTool('readText'));
document.getElementById('clear').addEventListener('click', () => runTabTool('clear'));
document.getElementById('newTabBtn').addEventListener('click', async () => {
  await chrome.tabs.create({ active: true });
  setStatus('Opened a new tab.');
});
document.getElementById('closeTabBtn').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (Number.isInteger(tab?.id)) {
    await chrome.tabs.remove(tab.id);
    setStatus('Closed the active tab.');
  }
});
connectBtn.addEventListener('click', connectCoordinator);
sendBtn.addEventListener('click', sendChat);
stopBtn.addEventListener('click', () => {
  activeAbort?.abort();
  runTabTool('clear').catch(() => {});
  setStatus('Stopped.');
});
promptInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendChat();
  }
});
