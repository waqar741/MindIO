import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DurableQueue } from './queue.mjs';
import { createLocalDaemon, createFakeWorker, createOllamaWorker } from './daemon.mjs';
import { createOllamaAdapter, assertLoopbackUrl } from './ollama.mjs';

function withTempDb(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'mind-io-daemon-'));
  const dbPath = join(dir, 'queue.sqlite');
  try {
    return fn(dbPath);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function withTempDbAsync(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'mind-io-daemon-'));
  const dbPath = join(dir, 'queue.sqlite');
  try {
    return await fn(dbPath);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const baseTask = (overrides = {}) => ({
  idempotencyKey: 'idem-001',
  workspaceId: 'ws-local',
  originDeviceId: 'dev-main',
  capability: 'text-generation',
  contextTokens: 2048,
  minFreeMiB: 512,
  privacy: 'local-only',
  route: { kind: 'auto' },
  modelDigests: ['fake:synthetic-v1'],
  sideEffect: 'read-only',
  maxAttempts: 2,
  payload: { fixture: 'hello', prompt: 'synthetic-prompt-must-not-leak' },
  ...overrides,
});

function makeDevice({ now, digest = 'fake:synthetic-v1', busy = false, revoked = false, id = 'dev-main', localAuthorized = true }) {
  return {
    id,
    workspaceId: 'ws-local',
    revoked,
    localAuthorized,
    heartbeat: {
      at: now,
      localBusy: busy,
      thermalOk: true,
      freeMiB: 4096,
      activeJobs: 0,
      maxJobs: 1,
      models: [{ digest, ready: true, warm: true, maxContextTokens: 4096, capabilities: ['text-generation'], measuredLatencyMs: 5 }],
    },
  };
}

test('duplicate submit deduplicates atomically and isolates workspaces', () => {
  withTempDb(dbPath => {
    const q = new DurableQueue(dbPath);
    try {
      const first = q.submit(baseTask({ idempotencyKey: 'dup-key' }), { now: 1000 });
      assert.equal(first.ok, true);
      assert.equal(first.deduplicated, false);

      const second = q.submit(baseTask({ idempotencyKey: 'dup-key' }), { now: 1010 });
      assert.equal(second.ok, true);
      assert.equal(second.deduplicated, true);
      assert.equal(second.job.id, first.job.id);

      const crossWs = q.submit(baseTask({ idempotencyKey: 'dup-key', workspaceId: 'ws-other' }), { now: 1020 });
      assert.equal(crossWs.ok, false);
      assert.equal(crossWs.reason, 'idempotency-scope-mismatch');
      assert.equal(q.counts().queued, 1);
    } finally {
      q.close();
    }
  });
});

test('atomic claim reuses router eligibility and prevents double claim', () => {
  withTempDb(dbPath => {
    const q = new DurableQueue(dbPath);
    const q2 = new DurableQueue(dbPath);
    try {
      const now = 5000;
      const submitted = q.submit(baseTask({ idempotencyKey: 'atomic-1' }), { now });
      const conflict = q.submit(baseTask({
        idempotencyKey: 'conflict-1',
        privacy: 'local-only',
        route: { kind: 'pinned', deviceId: 'dev-remote' },
      }), { now: now + 1 });

      // Busy device queues the valid job while conflict abstains.
      const busyRes = q.claimNext([makeDevice({ now, busy: true })], { now });
      assert.equal(busyRes.ok, true);
      assert.equal(busyRes.claimed, false);
      assert.equal(q.getJob(submitted.job.id).status, 'queued');
      assert.equal(q.getJob(conflict.job.id).status, 'abstained');

      // Two separate DB handles racing to claim the single queued job: only one wins.
      const devices = [makeDevice({ now })];
      const c1 = q.claimNext(devices, { now, leaseMs: 1000 });
      const c2 = q2.claimNext(devices, { now, leaseMs: 1000 });
      assert.equal(c1.claimed, true);
      assert.equal(c2.claimed, false);
      assert.equal(c1.job.id, submitted.job.id);
      assert.equal(c1.attempt.attemptNumber, 1);
    } finally {
      q.close();
      q2.close();
    }
  });
});

test('fake worker streams chunks with separated timing metrics and redacted status', async () => {
  await withTempDbAsync(async dbPath => {
    let t = 10_000;
    const daemon = createLocalDaemon({
      dbPath,
      worker: createFakeWorker(),
      clock: () => t,
    });
    try {
      const sub = daemon.submit(baseTask({ idempotencyKey: 'stream-1', payload: { fixture: 'route', prompt: 'SECRET_PROMPT_TEXT' } }));
      t += 250; // Simulate 250 ms queue wait.
      const res = await daemon.runNext();
      assert.equal(res.ok, true);
      assert.equal(res.job.status, 'completed');
      assert.equal(res.job.result.text, 'Direct dispatch example.');
      assert.equal(res.job.result.chunkCount, 3);
      assert.equal(res.metrics.queueWaitMs, 250);
      assert.equal(typeof res.metrics.ackMs, 'number');
      assert.equal(typeof res.metrics.firstChunkMs, 'number');
      assert.equal(res.metrics.modelLoadMs, 0);
      assert.equal(typeof res.metrics.totalMs, 'number');

      // Status snapshot must not leak prompt or output.
      const snap = JSON.stringify(daemon.statusSnapshot());
      assert.equal(snap.includes('SECRET_PROMPT_TEXT'), false);
      assert.equal(snap.includes('Direct dispatch example.'), false);
      assert.equal(daemon.statusSnapshot().counts.completed, 1);
    } finally {
      daemon.close();
    }
  });
});

test('disconnect requeues read-only job within bounded retries and succeeds on retry', async () => {
  await withTempDbAsync(async dbPath => {
    let call = 0;
    const worker = createFakeWorker({
      behavior: async ({ onChunk }) => {
        call += 1;
        if (call === 1) {
          await onChunk('partial ');
          const err = new Error('simulated drop');
          err.code = 'DISCONNECTED';
          throw err;
        }
        return null; // Fall through to normal synthetic completion.
      },
    });
    const daemon = createLocalDaemon({ dbPath, worker });
    try {
      const sub = daemon.submit(baseTask({ idempotencyKey: 'drop-read', sideEffect: 'read-only', maxAttempts: 2 }));
      const first = await daemon.runNext();
      assert.equal(first.ok, false);
      assert.equal(first.reason, 'worker-disconnected');
      assert.equal(first.nextStatus, 'queued');

      const second = await daemon.runNext();
      assert.equal(second.ok, true);
      assert.equal(second.job.status, 'completed');
      assert.equal(second.job.attemptCount, 2);
      assert.equal(second.job.result.text, 'Synthetic worker ready.');

      const attempts = daemon.queue.getAttempts(sub.job.id);
      assert.equal(attempts.length, 2);
      assert.equal(attempts[0].status, 'disconnected');
      assert.equal(attempts[1].status, 'completed');
    } finally {
      daemon.close();
    }
  });
});

test('exhausted read-only retry budget ends in failed; uncertain write moves to reconcile_required', async () => {
  await withTempDbAsync(async dbPath => {
    const failingWorker = createFakeWorker({
      behavior: async () => {
        const err = new Error('drop');
        err.code = 'DISCONNECTED';
        throw err;
      },
    });
    const daemon = createLocalDaemon({ dbPath, worker: failingWorker });
    try {
      const r = daemon.submit(baseTask({ idempotencyKey: 'exhaust-1', sideEffect: 'read-only', maxAttempts: 2 }));
      await daemon.runNext();
      assert.equal(daemon.queue.getJob(r.job.id).status, 'queued');
      await daemon.runNext();
      assert.equal(daemon.queue.getJob(r.job.id).status, 'failed');

      const w = daemon.submit(baseTask({ idempotencyKey: 'write-1', sideEffect: 'write', maxAttempts: 1 }));
      const wRes = await daemon.runNext();
      assert.equal(wRes.ok, false);
      assert.equal(wRes.nextStatus, 'reconcile_required');
      assert.equal(daemon.queue.getJob(w.job.id).status, 'reconcile_required');

      // Ensure uncertain write is never auto-replayed.
      const next = await daemon.runNext();
      assert.equal(next.claimed, false);
    } finally {
      daemon.close();
    }
  });
});

test('late chunk and late completion from stale attempt are rejected; winning duplicate completion is idempotent', () => {
  withTempDb(dbPath => {
    const q = new DurableQueue(dbPath);
    try {
      const now = 1000;
      const devices = [makeDevice({ now })];
      const sub = q.submit(baseTask({ idempotencyKey: 'fence-1', maxAttempts: 2 }), { now });

      const att1 = q.claimNext(devices, { now, leaseMs: 500 });
      assert.equal(att1.claimed, true);
      assert.equal(q.ackAttempt({ jobId: sub.job.id, attemptId: att1.attempt.attemptId, deviceId: 'dev-main', now: now + 50 }).ok, true);

      // Lease expires at 1500; attempt 1 is expired and job is reclaimed as attempt 2.
      const exp = q.expireLeases({ now: 1500 });
      assert.equal(exp.expired, 1);
      assert.equal(exp.requeued, 1);

      const att2 = q.claimNext([makeDevice({ now: 1600 })], { now: 1600, leaseMs: 1000 });
      assert.equal(att2.claimed, true);
      assert.equal(att2.attempt.attemptNumber, 2);
      assert.notEqual(att2.attempt.attemptId, att1.attempt.attemptId);

      // Late frames from attempt 1 must be rejected.
      const lateChunk = q.appendChunk({ jobId: sub.job.id, attemptId: att1.attempt.attemptId, deviceId: 'dev-main', seq: 0, chunk: 'STALE', now: 1650 });
      assert.equal(lateChunk.ok, false);
      assert.equal(lateChunk.reason, 'stale-attempt');

      const lateDone = q.completeAttempt({ jobId: sub.job.id, attemptId: att1.attempt.attemptId, deviceId: 'dev-main', now: 1660 });
      assert.equal(lateDone.ok, false);
      assert.equal(lateDone.reason, 'stale-attempt');

      // Attempt 2 completes cleanly; duplicate completion is idempotent.
      assert.equal(q.appendChunk({ jobId: sub.job.id, attemptId: att2.attempt.attemptId, deviceId: 'dev-main', seq: 0, chunk: 'FRESH', now: 1700 }).ok, true);
      const done1 = q.completeAttempt({ jobId: sub.job.id, attemptId: att2.attempt.attemptId, deviceId: 'dev-main', now: 1710 });
      assert.equal(done1.ok, true);
      assert.equal(done1.deduplicated, false);
      assert.equal(done1.job.result.text, 'FRESH');

      const doneDup = q.completeAttempt({ jobId: sub.job.id, attemptId: att2.attempt.attemptId, deviceId: 'dev-main', now: 1720 });
      assert.equal(doneDup.ok, true);
      assert.equal(doneDup.deduplicated, true);

      // Late completion of attempt 1 after attempt 2 already completed must still fail.
      const postLate = q.completeAttempt({ jobId: sub.job.id, attemptId: att1.attempt.attemptId, deviceId: 'dev-main', now: 1730 });
      assert.equal(postLate.ok, false);
      assert.equal(postLate.reason, 'stale-attempt');
    } finally {
      q.close();
    }
  });
});

test('recovery restores durable queue across restart and reconciles expired writes', () => {
  withTempDb(dbPath => {
    const q1 = new DurableQueue(dbPath);
    const rJob = q1.submit(baseTask({ idempotencyKey: 'rec-read', sideEffect: 'read-only', maxAttempts: 2 }), { now: 1000 });
    const wJob = q1.submit(baseTask({ idempotencyKey: 'rec-write', sideEffect: 'write', maxAttempts: 1 }), { now: 1001 });
    const dev = [makeDevice({ now: 1000 })];
    q1.claimNext(dev, { now: 1000, leaseMs: 500 });
    q1.claimNext(dev, { now: 1000, leaseMs: 500 });
    q1.close();

    // Simulate process restart after lease expiry.
    const q2 = new DurableQueue(dbPath);
    try {
      const recovered = q2.recover({ now: 2000 });
      assert.equal(recovered.expired, 2);
      assert.equal(recovered.requeued, 1);
      assert.equal(recovered.reconcileRequired, 1);
      assert.equal(q2.getJob(rJob.job.id).status, 'queued');
      assert.equal(q2.getJob(wJob.job.id).status, 'reconcile_required');
    } finally {
      q2.close();
    }
  });
});

test('ollama adapter enforces loopback-only single model without pulling or network calls', async () => {
  assert.throws(() => assertLoopbackUrl('http://example.com:11434'), /non-loopback/);
  assert.throws(() => assertLoopbackUrl('https://127.0.0.1:11434'), /http:\/\//);
  assert.throws(() => assertLoopbackUrl('http://user:pass@127.0.0.1:11434'), /credentials/);
  assert.throws(() => createOllamaAdapter({ model: '' }), /one valid model tag/);
  assert.equal(assertLoopbackUrl('http://127.0.0.1:11434/'), 'http://127.0.0.1:11434');

  const seenUrls = [];
  const mockFetch = async (url, opts) => {
    seenUrls.push({ url, method: opts?.method });
    if (url.endsWith('/api/tags')) {
      return new Response(JSON.stringify({
        models: [{ name: 'qwen2.5-coder:1.5b-base', digest: '02e0f2817a89', size: 986000000 }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.endsWith('/api/generate')) {
      const body = JSON.parse(opts.body);
      assert.equal(body.model, 'qwen2.5-coder:1.5b-base');
      assert.equal(body.stream, true);
      const ndjson = [
        JSON.stringify({ response: 'Hello ', done: false }),
        JSON.stringify({ response: 'world.', done: false }),
        JSON.stringify({ response: '', done: true, load_duration: 120_000_000, prompt_eval_duration: 20_000_000, eval_duration: 80_000_000, eval_count: 2 }),
      ].join('\n') + '\n';
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(ndjson));
          controller.close();
        },
      }), { status: 200 });
    }
    throw new Error(`unexpected URL: ${url}`);
  };

  const adapter = createOllamaAdapter({ model: 'qwen2.5-coder:1.5b-base', fetchImpl: mockFetch });
  const missingAdapter = createOllamaAdapter({ model: 'not-installed:latest', fetchImpl: mockFetch });

  const probeMissing = await missingAdapter.probe();
  assert.equal(probeMissing.ready, false);
  assert.equal(probeMissing.reason, 'model-not-installed');

  await withTempDbAsync(async dbPath => {
    const worker = createOllamaWorker(adapter);
    const probeOk = await worker.probe();
    assert.equal(probeOk.ready, true);
    assert.equal(probeOk.digest, 'ollama:02e0f2817a89');

    const daemon = createLocalDaemon({ dbPath, worker });
    try {
      daemon.submit(baseTask({
        idempotencyKey: 'ollama-1',
        modelDigests: [probeOk.digest],
        payload: { prompt: 'Say hello.' },
      }));
      const res = await daemon.runNext();
      assert.equal(res.ok, true);
      assert.equal(res.job.result.text, 'Hello world.');
      assert.equal(res.metrics.modelLoadMs, 120);
      assert.equal(res.metrics.inferenceMs, 80);
    } finally {
      daemon.close();
    }
  });

  // Never calls /api/pull or any external host.
  assert.equal(seenUrls.some(u => u.url.includes('/api/pull')), false);
  assert.equal(seenUrls.every(u => u.url.startsWith('http://127.0.0.1:11434/')), true);
});
