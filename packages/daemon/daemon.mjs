import { performance } from 'node:perf_hooks';
import { DurableQueue } from './queue.mjs';

const immediate = () => new Promise(resolve => setImmediate(resolve));

export const FAKE_FIXTURES = Object.freeze({
  hello: ['Synthetic ', 'worker ', 'ready.'],
  route: ['Direct ', 'dispatch ', 'example.'],
});

/**
 * Deterministic model-free fake worker for loopback daemon and fault-injection tests.
 */
export function createFakeWorker({
  digest = 'fake:synthetic-v1',
  capabilities = ['text-generation'],
  maxContextTokens = 4096,
  measuredLatencyMs = 5,
  behavior = null,
} = {}) {
  let warm = true;

  return {
    backend: 'fake',
    model: 'fake-synthetic',
    digest,
    capabilities,
    maxContextTokens,
    get warm() { return warm; },
    async probe() {
      return { ready: true, model: 'fake-synthetic', digest, sizeBytes: 0 };
    },
    async run({ job, attempt, signal, onChunk }) {
      const started = performance.now();
      const chunks = FAKE_FIXTURES[job.payload?.fixture] ?? FAKE_FIXTURES.hello;

      if (typeof behavior === 'function') {
        const res = await behavior({ job, attempt, signal, onChunk, chunks });
        if (res) return res;
      }

      let firstChunkMs = null;
      for (const chunk of chunks) {
        if (signal?.aborted) {
          const err = new Error('worker-disconnected');
          err.code = 'DISCONNECTED';
          throw err;
        }
        await immediate();
        firstChunkMs ??= performance.now() - started;
        await onChunk(chunk);
      }
      warm = true;
      return {
        chunkCount: chunks.length,
        metrics: {
          model: 'fake-synthetic',
          firstChunkMs,
          loadMs: 0,
          promptEvalMs: 0,
          inferenceMs: performance.now() - started,
          evalCount: chunks.length,
          totalMs: performance.now() - started,
        },
      };
    },
    modelEntry() {
      return {
        digest,
        ready: true,
        warm,
        maxContextTokens,
        capabilities,
        measuredLatencyMs,
      };
    },
  };
}

/**
 * Wraps a single-model loopback Ollama adapter as a local daemon worker.
 */
export function createOllamaWorker(adapter, {
  digest,
  capabilities = ['text-generation'],
  maxContextTokens = 4096,
  measuredLatencyMs = 250,
} = {}) {
  if (!adapter || adapter.backend !== 'ollama') {
    throw new TypeError('expected createOllamaAdapter() instance');
  }
  let cachedDigest = digest ?? `ollama:${adapter.model}`;
  let ready = false;
  let warm = false;

  return {
    backend: 'ollama',
    model: adapter.model,
    get digest() { return cachedDigest; },
    async probe({ signal } = {}) {
      const status = await adapter.probe({ signal });
      ready = status.ready;
      if (status.ready && status.digest) cachedDigest = status.digest;
      return status;
    },
    async run({ job, signal, onChunk }) {
      const prompt = typeof job.payload?.prompt === 'string' ? job.payload.prompt : '';
      const system = typeof job.payload?.system === 'string' ? job.payload.system : undefined;
      const format = job.payload?.format === 'json' ? 'json' : undefined;
      const maxTokens = Number.isSafeInteger(job.payload?.maxTokens) ? job.payload.maxTokens : 384;
      const result = await adapter.run({
        prompt,
        system,
        format,
        maxTokens,
        contextTokens: job.contextTokens,
        signal,
        onChunk,
      });
      warm = true;
      return result;
    },
    modelEntry() {
      return {
        digest: cachedDigest,
        ready,
        warm,
        maxContextTokens,
        capabilities,
        measuredLatencyMs,
      };
    },
  };
}

/**
 * Local Mind IO coordinator daemon backed by DurableQueue (SQLite WAL)
 * and packages/router eligibility checks.
 */
export function createLocalDaemon({
  dbPath,
  workspaceId = 'ws-local',
  originDeviceId = 'dev-main',
  worker = createFakeWorker(),
  extraDevices = [],
  clock = () => Date.now(),
  leaseMs = 65_000,
  maxHeartbeatAgeMs = 15_000,
  maxJobs = 1,
  freeMiB = 4096,
  thermalOk = true,
} = {}) {
  const queue = new DurableQueue(dbPath);
  let localBusy = false;
  let activeJobs = 0;
  let lastHeartbeatAt = clock();
  let closed = false;
  const inFlight = new Map();

  function refreshHeartbeat(now = clock()) {
    lastHeartbeatAt = now;
  }

  function setLocalBusy(busy) {
    localBusy = Boolean(busy);
    refreshHeartbeat();
  }

  function buildDeviceRegistry() {
    const localDevice = {
      id: originDeviceId,
      workspaceId,
      revoked: false,
      localAuthorized: true,
      heartbeat: {
        at: lastHeartbeatAt,
        localBusy,
        thermalOk,
        freeMiB,
        activeJobs,
        maxJobs,
        models: [worker.modelEntry()],
      },
    };
    return [localDevice, ...extraDevices];
  }

  function submit(task) {
    return queue.submit({
      ...task,
      workspaceId: task.workspaceId ?? workspaceId,
      originDeviceId: task.originDeviceId ?? originDeviceId,
    }, { now: clock() });
  }

  function recover() {
    return queue.recover({ now: clock() });
  }

  /**
   * Expires stale leases, atomically claims one eligible queued job via packages/router,
   * and executes it on the configured worker with attempt-ID fencing.
   */
  async function runNext() {
    if (closed) return { ok: false, reason: 'daemon-closed' };
    const now = clock();
    queue.expireLeases({ now });
    refreshHeartbeat(now);

    const claim = queue.claimNext(buildDeviceRegistry(), { now, leaseMs, maxHeartbeatAgeMs });
    if (!claim.ok || !claim.claimed) return claim;

    const { job, attempt } = claim;
    const isLocal = attempt.deviceId === originDeviceId;
    if (!isLocal) {
      // Remote paired transport is a separate next gate; fail closed here.
      queue.failAttempt({
        jobId: job.id,
        attemptId: attempt.attemptId,
        deviceId: attempt.deviceId,
        reason: 'remote-transport-not-configured',
        attemptStatus: 'failed',
        uncertainWrite: job.sideEffect === 'write',
        now: clock(),
      });
      return { ok: false, reason: 'remote-transport-not-configured', jobId: job.id };
    }

    const queueWaitMs = Math.max(0, attempt.startedAt - job.createdAt);
    const dispatchPerf = performance.now();
    const controller = new AbortController();
    inFlight.set(attempt.attemptId, controller);
    activeJobs += 1;

    try {
      const ackAt = clock();
      const ack = queue.ackAttempt({
        jobId: job.id,
        attemptId: attempt.attemptId,
        deviceId: attempt.deviceId,
        now: ackAt,
      });
      if (!ack.ok) return { ok: false, reason: ack.reason, jobId: job.id, attemptId: attempt.attemptId };
      const ackMs = performance.now() - dispatchPerf;

      let seq = 0;
      let firstChunkMs = null;

      const workerRes = await worker.run({
        job,
        attempt,
        signal: controller.signal,
        onChunk: async chunk => {
          firstChunkMs ??= performance.now() - dispatchPerf;
          const res = queue.appendChunk({
            jobId: job.id,
            attemptId: attempt.attemptId,
            deviceId: attempt.deviceId,
            seq,
            chunk,
            now: clock(),
          });
          if (!res.ok) {
            const err = new Error(res.reason);
            err.code = 'FENCE_REJECTED';
            throw err;
          }
          seq += 1;
        },
      });

      const totalMs = performance.now() - dispatchPerf;
      const metrics = {
        queueWaitMs,
        ackMs,
        modelLoadMs: workerRes?.metrics?.loadMs ?? null,
        firstChunkMs: firstChunkMs ?? workerRes?.metrics?.firstChunkMs ?? null,
        inferenceMs: workerRes?.metrics?.inferenceMs ?? null,
        totalMs,
      };

      const done = queue.completeAttempt({
        jobId: job.id,
        attemptId: attempt.attemptId,
        deviceId: attempt.deviceId,
        metrics,
        now: clock(),
      });
      if (!done.ok) {
        return { ok: false, reason: done.reason, jobId: job.id, attemptId: attempt.attemptId };
      }

      return {
        ok: true,
        claimed: true,
        job: done.job,
        attempt: done.attempt,
        metrics,
      };
    } catch (error) {
      const disconnected = error?.code === 'DISCONNECTED' || controller.signal.aborted;
      const safeCodes = new Set(['ollama-timeout', 'ollama-stream-missing', 'ollama-runtime-error', 'chunk-limit-exceeded', 'lease-expired']);
      const msg = typeof error?.message === 'string' ? error.message : '';
      const reason = error?.code === 'FENCE_REJECTED'
        ? msg
        : (disconnected ? 'worker-disconnected' : (safeCodes.has(msg) || /^ollama-http-\d{3}$/.test(msg) ? msg : 'worker-error'));

      // Only fail the attempt if it is still the active fenced owner.
      const failRes = queue.failAttempt({
        jobId: job.id,
        attemptId: attempt.attemptId,
        deviceId: attempt.deviceId,
        reason,
        attemptStatus: disconnected ? 'disconnected' : 'failed',
        uncertainWrite: job.sideEffect === 'write',
        now: clock(),
      });

      return {
        ok: false,
        claimed: true,
        jobId: job.id,
        attemptId: attempt.attemptId,
        reason,
        nextStatus: failRes.ok ? failRes.nextStatus : null,
      };
    } finally {
      inFlight.delete(attempt.attemptId);
      activeJobs = Math.max(0, activeJobs - 1);
      refreshHeartbeat();
    }
  }

  /**
   * Allowlisted redacted metadata snapshot safe for status-only observers.
   * Never includes prompts, file names, screenshots, raw exceptions, or model output.
   */
  function statusSnapshot() {
    return {
      schemaVersion: 1,
      workspaceId,
      deviceId: originDeviceId,
      backend: worker.backend,
      localBusy,
      activeJobs,
      maxJobs,
      counts: queue.counts(),
      updatedAt: clock(),
    };
  }

  function close() {
    if (closed) return;
    closed = true;
    for (const controller of inFlight.values()) controller.abort(new Error('daemon-closed'));
    inFlight.clear();
    queue.close();
  }

  return {
    queue,
    worker,
    submit,
    recover,
    runNext,
    setLocalBusy,
    refreshHeartbeat,
    buildDeviceRegistry,
    statusSnapshot,
    close,
  };
}
