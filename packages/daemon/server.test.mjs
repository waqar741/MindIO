import test from 'node:test';
import assert from 'node:assert/strict';
import { createCoordinatorServer } from './server.mjs';
import { createFakeWorker } from './daemon.mjs';
import { validateDraftActions, parseModelReply } from './protocol.mjs';

test('coordinator rejects missing/invalid bearer token and serves redacted health', async () => {
  const srv = await createCoordinatorServer({
    port: 0,
    token: 'test-token-0123456789abcdef',
    worker: createFakeWorker(),
  });
  try {
    const noAuth = await fetch(`${srv.origin}/v1/health`);
    assert.equal(noAuth.status, 401);

    const badAuth = await fetch(`${srv.origin}/v1/health`, {
      headers: { Authorization: 'Bearer wrong-token-0123456789abcdef' },
    });
    assert.equal(badAuth.status, 401);

    const ok = await fetch(`${srv.origin}/v1/health`, {
      headers: { Authorization: `Bearer ${srv.token}` },
    });
    assert.equal(ok.status, 200);
    const data = await ok.json();
    assert.equal(data.ok, true);
    assert.equal(data.backend, 'fake');
    assert.equal(data.ready, true);
  } finally {
    await srv.close();
  }
});

test('coordinator validates draft fill actions and blocks submit, password, and unknown IDs', async () => {
  const modelJson = JSON.stringify({
    reply: 'Drafted safe fields only.',
    actions: [
      { type: 'fill', elementId: 1, value: 'Alex Rivera' },
      { type: 'fill', elementId: 2, value: 'should-block-password' },
      { type: 'submit', elementId: 3, value: '' },
      { type: 'fill', elementId: 99, value: 'unknown' },
    ],
  });

  const worker = createFakeWorker({
    behavior: async ({ onChunk }) => {
      await onChunk(modelJson);
      return {
        chunkCount: 1,
        metrics: { firstChunkMs: 1, loadMs: 0, inferenceMs: 2, totalMs: 3 },
      };
    },
  });

  const srv = await createCoordinatorServer({
    port: 0,
    token: 'test-token-abcdef0123456789',
    worker,
  });
  try {
    const res = await fetch(`${srv.origin}/v1/chat`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${srv.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        prompt: 'Fill my name',
        snapshotId: 'snap_1',
        origin: 'http://127.0.0.1:4173',
        controls: [
          { id: 1, kind: 'input', type: 'text', label: 'Full Name', sensitive: false },
          { id: 2, kind: 'input', type: 'password', label: 'Password', sensitive: true },
          { id: 3, kind: 'button', type: 'submit', label: 'Submit', sensitive: false },
        ],
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.reply, 'Drafted safe fields only.');
    assert.equal(data.actions.length, 1);
    assert.deepEqual(data.actions[0], {
      type: 'fill',
      elementId: 1,
      label: 'Full Name',
      kind: 'input',
      value: 'Alex Rivera',
    });
    assert.equal(data.rejectedCount, 3);
  } finally {
    await srv.close();
  }
});

test('coordinator rejects non-loopback bind host, validates tab actions, and blocks unsafe URLs', async () => {
  await assert.rejects(() => createCoordinatorServer({ host: '0.0.0.0', token: '0123456789abcdef0123' }), /loopback/);
  assert.deepEqual(parseModelReply('Hello there!'), { reply: 'Hello there!', rawActions: [] });
  const checked = validateDraftActions([
    { type: 'click', elementId: 1 },
    { type: 'open_tab', url: 'https://example.com/docs' },
    { type: 'open_tab', url: 'chrome://settings' },
    { type: 'open_tab', url: 'javascript:alert(1)' },
    { type: 'open_tab', url: 'https://chromewebstore.google.com/detail/x' },
    { type: 'close_tab' },
  ], [{ id: 1, kind: 'button', type: '', label: 'Go', sensitive: false }]);
  assert.deepEqual(checked.actions, [
    { type: 'open_tab', url: 'https://example.com/docs' },
    { type: 'close_tab' },
  ]);
  assert.equal(checked.rejected.length, 4);
});
