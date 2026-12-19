import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { decideRoute } from '../router/scheduler.mjs';

const token = x => typeof x === 'string' && /^[a-zA-Z0-9_.:@/-]{1,160}$/.test(x);
const uint = x => Number.isSafeInteger(x) && x >= 0;
const positive = x => uint(x) && x > 0;
const sideEffects = new Set(['read-only', 'write']);
const privacyModes = new Set(['local-only', 'paired-only']);
const MAX_CHUNK_CHARS = 4096;
const MAX_CHUNKS_PER_ATTEMPT = 1024;
const MAX_PAYLOAD_BYTES = 16_384;

function validateTask(task) {
  if (!task || typeof task !== 'object') return 'invalid-task';
  if (!token(task.idempotencyKey)) return 'invalid-idempotency-key';
  if (!token(task.workspaceId) || !token(task.originDeviceId) || !token(task.capability)) return 'invalid-scope';
  if (!positive(task.contextTokens) || !positive(task.minFreeMiB)) return 'invalid-resources';
  if (!privacyModes.has(task.privacy)) return 'invalid-privacy';
  if (!task.route || !((task.route.kind === 'auto' && task.route.deviceId === undefined) ||
      (task.route.kind === 'pinned' && token(task.route.deviceId)))) return 'invalid-route';
  if (!Array.isArray(task.modelDigests) || task.modelDigests.length === 0 ||
      !task.modelDigests.every(token) || new Set(task.modelDigests).size !== task.modelDigests.length) {
    return 'invalid-model-digests';
  }
  const sideEffect = task.sideEffect ?? 'read-only';
  if (!sideEffects.has(sideEffect)) return 'invalid-side-effect';
  const maxAttempts = task.maxAttempts ?? (sideEffect === 'write' ? 1 : 2);
  if (!positive(maxAttempts) || maxAttempts > 5) return 'invalid-max-attempts';
  if (task.payload !== undefined) {
    let bytes;
    try { bytes = Buffer.byteLength(JSON.stringify(task.payload)); } catch { return 'invalid-payload'; }
    if (bytes > MAX_PAYLOAD_BYTES) return 'payload-too-large';
  }
  return null;
}

function rowToJob(row) {
  if (!row) return null;
  return {
    id: row.id,
    idempotencyKey: row.idempotency_key,
    workspaceId: row.workspace_id,
    originDeviceId: row.origin_device_id,
    capability: row.capability,
    contextTokens: row.context_tokens,
    minFreeMiB: row.min_free_mib,
    privacy: row.privacy,
    route: row.route_kind === 'pinned'
      ? { kind: 'pinned', deviceId: row.route_device_id }
      : { kind: 'auto' },
    modelDigests: JSON.parse(row.model_digests_json),
    sideEffect: row.side_effect,
    payload: row.payload_json ? JSON.parse(row.payload_json) : null,
    status: row.status,
    attemptCount: row.attempt_count,
    maxAttempts: row.max_attempts,
    activeAttemptId: row.active_attempt_id,
    activeDeviceId: row.active_device_id,
    activeModelDigest: row.active_model_digest,
    leaseExpiresAt: row.lease_expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
    result: row.result_json ? JSON.parse(row.result_json) : null,
    error: row.error,
    lastDecisionReason: row.last_decision_reason,
  };
}

function rowToAttempt(row) {
  if (!row) return null;
  return {
    attemptId: row.attempt_id,
    jobId: row.job_id,
    attemptNumber: row.attempt_number,
    deviceId: row.device_id,
    modelDigest: row.model_digest,
    transport: row.transport,
    status: row.status,
    leaseExpiresAt: row.lease_expires_at,
    lastSeq: row.last_seq,
    chunks: JSON.parse(row.chunks_json),
    metrics: row.metrics_json ? JSON.parse(row.metrics_json) : null,
    startedAt: row.started_at,
    ackedAt: row.acked_at,
    firstChunkAt: row.first_chunk_at,
    finishedAt: row.finished_at,
    error: row.error,
  };
}

function jobToRouterTask(job) {
  return {
    workspaceId: job.workspaceId,
    originDeviceId: job.originDeviceId,
    capability: job.capability,
    contextTokens: job.contextTokens,
    minFreeMiB: job.minFreeMiB,
    privacy: job.privacy,
    route: job.route,
    modelDigests: job.modelDigests,
  };
}

export class DurableQueue {
  #db;
  #closed = false;

  constructor(dbPath) {
    if (typeof dbPath !== 'string' || !dbPath.trim()) {
      throw new TypeError('dbPath must be a non-empty string');
    }
    this.#db = new DatabaseSync(dbPath);
    this.#db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        idempotency_key TEXT NOT NULL UNIQUE,
        workspace_id TEXT NOT NULL,
        origin_device_id TEXT NOT NULL,
        capability TEXT NOT NULL,
        context_tokens INTEGER NOT NULL,
        min_free_mib INTEGER NOT NULL,
        privacy TEXT NOT NULL,
        route_kind TEXT NOT NULL,
        route_device_id TEXT,
        model_digests_json TEXT NOT NULL,
        side_effect TEXT NOT NULL,
        payload_json TEXT,
        status TEXT NOT NULL,
        attempt_count INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL,
        active_attempt_id TEXT,
        active_device_id TEXT,
        active_model_digest TEXT,
        lease_expires_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        completed_at INTEGER,
        result_json TEXT,
        error TEXT,
        last_decision_reason TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_jobs_status_created ON jobs (status, created_at, id);
      CREATE INDEX IF NOT EXISTS idx_jobs_lease ON jobs (status, lease_expires_at);

      CREATE TABLE IF NOT EXISTS attempts (
        attempt_id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        attempt_number INTEGER NOT NULL,
        device_id TEXT NOT NULL,
        model_digest TEXT NOT NULL,
        transport TEXT NOT NULL,
        status TEXT NOT NULL,
        lease_expires_at INTEGER NOT NULL,
        last_seq INTEGER NOT NULL DEFAULT -1,
        chunks_json TEXT NOT NULL DEFAULT '[]',
        metrics_json TEXT,
        started_at INTEGER NOT NULL,
        acked_at INTEGER,
        first_chunk_at INTEGER,
        finished_at INTEGER,
        error TEXT
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_attempts_job_num ON attempts (job_id, attempt_number);
    `);
  }

  #assertOpen() {
    if (this.#closed) throw new Error('queue is closed');
  }

  #tx(fn) {
    this.#assertOpen();
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const value = fn();
      this.#db.exec('COMMIT');
      return value;
    } catch (error) {
      try { this.#db.exec('ROLLBACK'); } catch {}
      throw error;
    }
  }

  submit(task, { now = Date.now() } = {}) {
    if (!uint(now)) return { ok: false, reason: 'invalid-clock' };
    const invalid = validateTask(task);
    if (invalid) return { ok: false, reason: invalid };
    const sideEffect = task.sideEffect ?? 'read-only';
    const maxAttempts = task.maxAttempts ?? (sideEffect === 'write' ? 1 : 2);
    const payloadJson = task.payload === undefined ? null : JSON.stringify(task.payload);

    return this.#tx(() => {
      const existing = this.#db.prepare('SELECT * FROM jobs WHERE idempotency_key = ?').get(task.idempotencyKey);
      if (existing) {
        if (existing.workspace_id !== task.workspaceId) {
          return { ok: false, reason: 'idempotency-scope-mismatch' };
        }
        return { ok: true, deduplicated: true, job: rowToJob(existing) };
      }

      const id = `job_${randomUUID()}`;
      this.#db.prepare(`
        INSERT INTO jobs (
          id, idempotency_key, workspace_id, origin_device_id, capability,
          context_tokens, min_free_mib, privacy, route_kind, route_device_id,
          model_digests_json, side_effect, payload_json, status, attempt_count,
          max_attempts, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, ?, ?, ?)
      `).run(
        id, task.idempotencyKey, task.workspaceId, task.originDeviceId, task.capability,
        task.contextTokens, task.minFreeMiB, task.privacy, task.route.kind,
        task.route.kind === 'pinned' ? task.route.deviceId : null,
        JSON.stringify(task.modelDigests), sideEffect, payloadJson, maxAttempts, now, now
      );
      const inserted = this.#db.prepare('SELECT * FROM jobs WHERE id = ?').get(id);
      return { ok: true, deduplicated: false, job: rowToJob(inserted) };
    });
  }

  claimNext(devices, { now = Date.now(), leaseMs = 30_000, maxHeartbeatAgeMs = 15_000 } = {}) {
    if (!uint(now) || !positive(leaseMs) || !positive(maxHeartbeatAgeMs)) {
      return { ok: false, reason: 'invalid-options' };
    }

    return this.#tx(() => {
      const rows = this.#db.prepare(`
        SELECT * FROM jobs WHERE status = 'queued' ORDER BY created_at ASC, id ASC
      `).all();

      for (const row of rows) {
        const job = rowToJob(row);
        const decision = decideRoute(jobToRouterTask(job), devices, { now, maxHeartbeatAgeMs });

        if (decision.decision === 'abstain') {
          this.#db.prepare(`
            UPDATE jobs
            SET status = 'abstained', last_decision_reason = ?, error = ?, updated_at = ?
            WHERE id = ?
          `).run(decision.reason, decision.reason, now, job.id);
          continue;
        }

        if (decision.decision === 'queue') {
          this.#db.prepare(`
            UPDATE jobs SET last_decision_reason = ?, updated_at = ? WHERE id = ?
          `).run(decision.reason, now, job.id);
          continue;
        }

        // Atomic compare-and-claim inside BEGIN IMMEDIATE transaction.
        const attemptNumber = job.attemptCount + 1;
        const attemptId = `att_${randomUUID()}`;
        const leaseExpiresAt = now + leaseMs;
        const updated = this.#db.prepare(`
          UPDATE jobs
          SET status = 'claimed',
              attempt_count = ?,
              active_attempt_id = ?,
              active_device_id = ?,
              active_model_digest = ?,
              lease_expires_at = ?,
              last_decision_reason = NULL,
              updated_at = ?
          WHERE id = ? AND status = 'queued' AND active_attempt_id IS NULL
        `).run(attemptNumber, attemptId, decision.deviceId, decision.modelDigest, leaseExpiresAt, now, job.id);

        if (updated.changes !== 1) continue;

        this.#db.prepare(`
          INSERT INTO attempts (
            attempt_id, job_id, attempt_number, device_id, model_digest,
            transport, status, lease_expires_at, started_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'claimed', ?, ?)
        `).run(attemptId, job.id, attemptNumber, decision.deviceId, decision.modelDigest,
          decision.transport, leaseExpiresAt, now);

        return {
          ok: true,
          claimed: true,
          decision,
          job: rowToJob(this.#db.prepare('SELECT * FROM jobs WHERE id = ?').get(job.id)),
          attempt: rowToAttempt(this.#db.prepare('SELECT * FROM attempts WHERE attempt_id = ?').get(attemptId)),
        };
      }

      return { ok: true, claimed: false };
    });
  }

  #checkLease(job, attempt, { attemptId, deviceId, now }) {
    if (!job || !attempt) return 'not-found';
    if (job.status === 'completed') {
      return attempt.status === 'completed' ? 'already-completed' : 'stale-attempt';
    }
    if (job.active_attempt_id !== attemptId || attempt.attempt_id !== attemptId) return 'stale-attempt';
    if (job.active_device_id !== deviceId || attempt.device_id !== deviceId) return 'wrong-device';
    if (job.status !== 'claimed' && job.status !== 'running') return 'invalid-job-state';
    if (attempt.status !== 'claimed' && attempt.status !== 'running') return 'invalid-attempt-state';
    if (!uint(job.lease_expires_at) || job.lease_expires_at <= now) return 'lease-expired';
    return null;
  }

  ackAttempt({ jobId, attemptId, deviceId, now = Date.now() }) {
    if (!uint(now)) return { ok: false, reason: 'invalid-clock' };
    return this.#tx(() => {
      const job = this.#db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
      const attempt = this.#db.prepare('SELECT * FROM attempts WHERE attempt_id = ? AND job_id = ?').get(attemptId, jobId);
      const err = this.#checkLease(job, attempt, { attemptId, deviceId, now });
      if (err) return { ok: false, reason: err };

      const ackedAt = attempt.acked_at ?? now;
      this.#db.prepare(`UPDATE jobs SET status = 'running', updated_at = ? WHERE id = ?`).run(now, jobId);
      this.#db.prepare(`UPDATE attempts SET status = 'running', acked_at = ? WHERE attempt_id = ?`).run(ackedAt, attemptId);
      return { ok: true, attempt: rowToAttempt(this.#db.prepare('SELECT * FROM attempts WHERE attempt_id = ?').get(attemptId)) };
    });
  }

  appendChunk({ jobId, attemptId, deviceId, seq, chunk, now = Date.now() }) {
    if (!uint(now) || !uint(seq) || typeof chunk !== 'string' || chunk.length > MAX_CHUNK_CHARS) {
      return { ok: false, reason: 'invalid-chunk' };
    }
    return this.#tx(() => {
      const job = this.#db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
      const attempt = this.#db.prepare('SELECT * FROM attempts WHERE attempt_id = ? AND job_id = ?').get(attemptId, jobId);
      const err = this.#checkLease(job, attempt, { attemptId, deviceId, now });
      if (err) return { ok: false, reason: err };

      if (seq !== attempt.last_seq + 1) return { ok: false, reason: 'out-of-order-chunk' };
      const chunks = JSON.parse(attempt.chunks_json);
      if (chunks.length >= MAX_CHUNKS_PER_ATTEMPT) return { ok: false, reason: 'chunk-limit-exceeded' };

      chunks.push(chunk);
      const firstChunkAt = attempt.first_chunk_at ?? now;
      const ackedAt = attempt.acked_at ?? now;
      this.#db.prepare(`UPDATE jobs SET status = 'running', updated_at = ? WHERE id = ?`).run(now, jobId);
      this.#db.prepare(`
        UPDATE attempts
        SET status = 'running', last_seq = ?, chunks_json = ?, acked_at = ?, first_chunk_at = ?
        WHERE attempt_id = ?
      `).run(seq, JSON.stringify(chunks), ackedAt, firstChunkAt, attemptId);

      return { ok: true, seq };
    });
  }

  completeAttempt({ jobId, attemptId, deviceId, metrics = null, now = Date.now() }) {
    if (!uint(now)) return { ok: false, reason: 'invalid-clock' };
    return this.#tx(() => {
      const job = this.#db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
      const attempt = this.#db.prepare('SELECT * FROM attempts WHERE attempt_id = ? AND job_id = ?').get(attemptId, jobId);
      if (!job || !attempt) return { ok: false, reason: 'not-found' };

      // Idempotent duplicate completion for the winning attempt only.
      if (job.status === 'completed' && attempt.status === 'completed' && attempt.device_id === deviceId) {
        return { ok: true, deduplicated: true, job: rowToJob(job), attempt: rowToAttempt(attempt) };
      }

      const err = this.#checkLease(job, attempt, { attemptId, deviceId, now });
      if (err) return { ok: false, reason: err };

      const chunks = JSON.parse(attempt.chunks_json);
      const result = { text: chunks.join(''), chunkCount: chunks.length, attemptId, deviceId, modelDigest: attempt.model_digest };
      const metricsJson = metrics ? JSON.stringify(metrics) : null;

      this.#db.prepare(`
        UPDATE attempts
        SET status = 'completed', metrics_json = ?, finished_at = ?
        WHERE attempt_id = ?
      `).run(metricsJson, now, attemptId);

      this.#db.prepare(`
        UPDATE jobs
        SET status = 'completed',
            active_attempt_id = NULL,
            active_device_id = NULL,
            active_model_digest = NULL,
            lease_expires_at = NULL,
            completed_at = ?,
            updated_at = ?,
            result_json = ?,
            error = NULL
        WHERE id = ?
      `).run(now, now, JSON.stringify(result), jobId);

      return {
        ok: true,
        deduplicated: false,
        job: rowToJob(this.#db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId)),
        attempt: rowToAttempt(this.#db.prepare('SELECT * FROM attempts WHERE attempt_id = ?').get(attemptId)),
      };
    });
  }

  #resolveInterruptedJob(job, attempt, { attemptStatus, reason, uncertainWrite, now }) {
    this.#db.prepare(`
      UPDATE attempts SET status = ?, error = ?, finished_at = ? WHERE attempt_id = ?
    `).run(attemptStatus, reason, now, attempt.attempt_id);

    let nextStatus;
    if (job.side_effect === 'write' && uncertainWrite !== false) {
      nextStatus = 'reconcile_required';
    } else if (job.attempt_count < job.max_attempts) {
      nextStatus = 'queued';
    } else {
      nextStatus = 'failed';
    }

    this.#db.prepare(`
      UPDATE jobs
      SET status = ?,
          active_attempt_id = NULL,
          active_device_id = NULL,
          active_model_digest = NULL,
          lease_expires_at = NULL,
          updated_at = ?,
          error = ?,
          last_decision_reason = ?
      WHERE id = ?
    `).run(nextStatus, now, nextStatus === 'queued' ? null : reason, reason, job.id);

    return nextStatus;
  }

  failAttempt({ jobId, attemptId, deviceId, reason = 'worker-failed', attemptStatus = 'failed', uncertainWrite = true, now = Date.now() }) {
    if (!uint(now)) return { ok: false, reason: 'invalid-clock' };
    const safeStatus = attemptStatus === 'disconnected' ? 'disconnected' : 'failed';
    return this.#tx(() => {
      const job = this.#db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
      const attempt = this.#db.prepare('SELECT * FROM attempts WHERE attempt_id = ? AND job_id = ?').get(attemptId, jobId);
      const err = this.#checkLease(job, attempt, { attemptId, deviceId, now });
      if (err) return { ok: false, reason: err };

      const nextStatus = this.#resolveInterruptedJob(job, attempt, {
        attemptStatus: safeStatus,
        reason: typeof reason === 'string' ? reason.slice(0, 120) : 'worker-failed',
        uncertainWrite,
        now,
      });

      return {
        ok: true,
        nextStatus,
        job: rowToJob(this.#db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId)),
      };
    });
  }

  expireLeases({ now = Date.now() } = {}) {
    if (!uint(now)) return { ok: false, reason: 'invalid-clock' };
    return this.#tx(() => {
      const expired = this.#db.prepare(`
        SELECT * FROM jobs
        WHERE status IN ('claimed', 'running') AND lease_expires_at IS NOT NULL AND lease_expires_at <= ?
      `).all(now);

      const summary = { expired: 0, requeued: 0, reconcileRequired: 0, failed: 0 };
      for (const job of expired) {
        const attempt = this.#db.prepare('SELECT * FROM attempts WHERE attempt_id = ?').get(job.active_attempt_id);
        if (!attempt) continue;
        summary.expired += 1;
        const nextStatus = this.#resolveInterruptedJob(job, attempt, {
          attemptStatus: 'expired',
          reason: 'lease-expired',
          uncertainWrite: true,
          now,
        });
        if (nextStatus === 'queued') summary.requeued += 1;
        else if (nextStatus === 'reconcile_required') summary.reconcileRequired += 1;
        else if (nextStatus === 'failed') summary.failed += 1;
      }
      return { ok: true, ...summary };
    });
  }

  recover({ now = Date.now() } = {}) {
    const expired = this.expireLeases({ now });
    return { ...expired, counts: this.counts() };
  }

  getJob(jobId) {
    this.#assertOpen();
    return rowToJob(this.#db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId));
  }

  getAttempts(jobId) {
    this.#assertOpen();
    return this.#db.prepare('SELECT * FROM attempts WHERE job_id = ? ORDER BY attempt_number ASC').all(jobId).map(rowToAttempt);
  }

  counts() {
    this.#assertOpen();
    const rows = this.#db.prepare('SELECT status, COUNT(*) AS count FROM jobs GROUP BY status').all();
    const out = { queued: 0, claimed: 0, running: 0, completed: 0, failed: 0, abstained: 0, reconcile_required: 0 };
    for (const row of rows) out[row.status] = row.count;
    return out;
  }

  close() {
    if (this.#closed) return;
    this.#closed = true;
    this.#db.close();
  }
}
