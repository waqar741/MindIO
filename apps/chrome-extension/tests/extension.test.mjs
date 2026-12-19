import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectPage, applyDraftFill, isSupportedPage } from '../inspect.mjs';

test('manifest has only temporary page access and loopback-only coordinator connection', async () => {
  const m = JSON.parse(await readFile(new URL('../manifest.json', import.meta.url)));
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(m.permissions, ['activeTab', 'scripting', 'sidePanel']);
  assert.deepEqual(m.host_permissions, ['http://127.0.0.1:4317/*']);
  for (const key of ['optional_host_permissions', 'content_scripts', 'externally_connectable', 'web_accessible_resources']) {
    assert.equal(Object.hasOwn(m, key), false);
  }
  const csp = m.content_security_policy.extension_pages;
  assert.match(csp, /connect-src http:\/\/127\.0\.0\.1:4317\b/);
  assert.equal(csp.includes(':11434'), false);
  assert.equal(csp.includes('*'), false);
  for (const key of [m.background.service_worker, m.side_panel.default_path]) {
    await readFile(new URL('../' + key, import.meta.url));
  }
});

test('restricted schemes and Chrome store are rejected before injection', () => {
  for (const u of ['chrome://extensions', 'file:///tmp/test.html', 'data:text/html,x', 'https://chromewebstore.google.com/detail/test', 'https://chrome.google.com/webstore/detail/test', undefined]) {
    assert.equal(isSupportedPage(u), false);
  }
  assert.equal(isSupportedPage('https://example.com/'), true);
  assert.equal(isSupportedPage('http://127.0.0.1:4173/'), true);
});

test('unsupported actions fail before touching a document', () => {
  assert.equal(inspectPage('submit').ok, false);
});

test('inspection returns aggregate control types without reading sensitive fields', () => {
  const box = { width: 20, height: 20, bottom: 30, right: 30, top: 10, left: 10 };
  const make = tag => ({
    tagName: tag,
    closest: () => null,
    matches: () => false,
    getAttribute: () => null,
    getBoundingClientRect: () => box,
    get value() { throw Error('value read'); },
    get textContent() { throw Error('text read'); },
    get href() { throw Error('url read'); },
  });
  const globals = {
    document: { documentElement: {}, querySelectorAll: () => [make('a'), make('button'), make('input')] },
    innerWidth: 50,
    innerHeight: 50,
    getComputedStyle: () => ({ visibility: 'visible', display: 'block', opacity: '1' }),
  };
  const prior = Object.fromEntries(Object.keys(globals).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  try {
    for (const [k, v] of Object.entries(globals)) Object.defineProperty(globalThis, k, { configurable: true, value: v });
    assert.deepEqual(inspectPage('inspect'), { ok: true, counts: { links: 1, buttons: 1, inputs: 1, other: 0 }, highlighted: 0, truncated: false });
  } finally {
    for (const [k, v] of Object.entries(prior)) {
      if (v) Object.defineProperty(globalThis, k, v);
      else delete globalThis[k];
    }
  }
});

test('applyDraftFill rejects stale snapshots, wrong origins, and sensitive fields', () => {
  const slot = Symbol.for('mind-io-snapshot');
  const events = [];
  const nameEl = {
    isConnected: true,
    value: '',
    style: { outline: '' },
    dispatchEvent: e => events.push(e.type),
  };
  const passEl = {
    isConnected: true,
    value: '',
    style: { outline: '' },
    dispatchEvent: () => { throw Error('must not touch password'); },
  };
  const globals = {
    location: { origin: 'http://127.0.0.1:4173' },
    HTMLInputElement: { prototype: {} },
    HTMLTextAreaElement: { prototype: {} },
    Event: class { constructor(type) { this.type = type; } },
  };
  const prior = Object.fromEntries(Object.keys(globals).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  try {
    for (const [k, v] of Object.entries(globals)) Object.defineProperty(globalThis, k, { configurable: true, value: v });
    globalThis[slot] = {
      snapshotId: 'snap_ok',
      origin: 'http://127.0.0.1:4173',
      elements: new Map([
        [1, { el: nameEl, kind: 'input', type: 'text', sensitive: false }],
        [2, { el: passEl, kind: 'input', type: 'password', sensitive: true }],
      ]),
    };

    // Stale snapshot rejected.
    const stale = applyDraftFill({ snapshotId: 'snap_old', origin: 'http://127.0.0.1:4173', fills: [{ elementId: 1, value: 'Alex' }] });
    assert.equal(stale.ok, false);

    // Wrong origin rejected.
    const wrongOrigin = applyDraftFill({ snapshotId: 'snap_ok', origin: 'https://evil.example', fills: [{ elementId: 1, value: 'Alex' }] });
    assert.equal(wrongOrigin.ok, false);

    // Valid field fills; password field skipped safely.
    const ok = applyDraftFill({
      snapshotId: 'snap_ok',
      origin: 'http://127.0.0.1:4173',
      fills: [{ elementId: 1, value: 'Alex Rivera' }, { elementId: 2, value: 'secret' }],
    });
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.filled, [1]);
    assert.equal(nameEl.value, 'Alex Rivera');
    assert.equal(passEl.value, '');
    assert.deepEqual(events, ['input', 'change']);
    assert.equal(ok.skipped.length, 1);
  } finally {
    delete globalThis[slot];
    for (const [k, v] of Object.entries(prior)) {
      if (v) Object.defineProperty(globalThis, k, v);
      else delete globalThis[k];
    }
  }
});
