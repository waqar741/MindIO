import http from 'node:http';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createLocalDaemon, createFakeWorker, createOllamaWorker } from './daemon.mjs';
import { createOllamaAdapter } from './ollama.mjs';
import {
  SCHEMA_VERSION,
  DEFAULT_COORDINATOR_HOST,
  DEFAULT_COORDINATOR_PORT,
  validateChatRequest,
  buildSystemPrompt,
  buildUserPrompt,
  parseModelReply,
  validateDraftActions,
} from './protocol.mjs';

const MAX_BODY_BYTES = 64 * 1024;

function isAllowedExtensionOrigin(origin) {
  return typeof origin === 'string' && /^chrome-extension:\/\/[a-p]{32}$/.test(origin);
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (isAllowedExtensionOrigin(origin)) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('access-control-allow-private-network', 'true');
    res.setHeader('vary', 'origin');
  }
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'authorization, content-type');
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

function hasValidToken(req, expectedToken) {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return false;
  const supplied = Buffer.from(header.slice('Bearer '.length));
  const expected = Buffer.from(expectedToken);
  if (supplied.length !== expected.length) return false;
  return timingSafeEqual(supplied, expected);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('body-too-large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('invalid-json'));
      }
    });
    req.on('error', () => reject(new Error('read-error')));
  });
}

/**
 * Authenticated loopback-only local coordinator HTTP server.
 * Connects the Mind IO Chrome side panel to the local durable daemon and
 * a single local model worker (Ollama loopback or fake test worker).
 */
export async function createCoordinatorServer({
  dbPath = ':memory:',
  host = DEFAULT_COORDINATOR_HOST,
  port = DEFAULT_COORDINATOR_PORT,
  token = randomBytes(24).toString('hex'),
  worker = createFakeWorker(),
} = {}) {
  if (host !== '127.0.0.1' && host !== '::1') {
    throw new Error('coordinator server must bind to loopback only (127.0.0.1 or ::1)');
  }
  if (typeof token !== 'string' || token.length < 16) {
    throw new TypeError('token must be at least 16 characters');
  }

  const daemon = createLocalDaemon({ dbPath, worker });
  let activeModelProbe = await worker.probe();

  const server = http.createServer(async (req, res) => {
    setCorsHeaders(req, res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (!hasValidToken(req, token)) {
      sendJson(res, 401, { ok: false, reason: 'unauthorized' });
      return;
    }

    let url;
    try { url = new URL(req.url, `http://${host}:${port}`); } catch {
      sendJson(res, 400, { ok: false, reason: 'bad-url' });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/v1/health') {
      activeModelProbe = await worker.probe();
      sendJson(res, 200, {
        ok: true,
        schemaVersion: SCHEMA_VERSION,
        backend: worker.backend,
        model: worker.model,
        ready: activeModelProbe.ready === true,
        digest: worker.digest,
        status: daemon.statusSnapshot(),
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/chat') {
      let body;
      try { body = await readJsonBody(req); } catch (err) {
        sendJson(res, err.message === 'body-too-large' ? 413 : 400, { ok: false, reason: err.message });
        return;
      }

      const validated = validateChatRequest(body);
      if (!validated.ok) {
        sendJson(res, 400, { ok: false, reason: validated.reason });
        return;
      }

      // Refresh worker readiness (no /api/pull, no fallback to another model).
      activeModelProbe = await worker.probe();
      if (!activeModelProbe.ready) {
        sendJson(res, 503, { ok: false, reason: activeModelProbe.reason || 'model-unavailable' });
        return;
      }

      const { prompt, snapshotId, origin, pageText, controls, contextTokens } = validated.value;
      const system = buildSystemPrompt({ hasControls: controls.length > 0 });
      const composedPrompt = buildUserPrompt({ prompt, origin, pageText, controls });

      const sub = daemon.submit({
        idempotencyKey: `chat_${randomUUID()}`,
        capability: 'text-generation',
        contextTokens,
        minFreeMiB: 256,
        privacy: 'local-only',
        route: { kind: 'auto' },
        modelDigests: [worker.digest],
        sideEffect: 'read-only',
        maxAttempts: 1,
        payload: {
          prompt: composedPrompt,
          system,
          format: worker.backend === 'ollama' ? 'json' : undefined,
          maxTokens: 256,
          fixture: 'hello',
        },
      });

      if (!sub.ok) {
        sendJson(res, 400, { ok: false, reason: sub.reason });
        return;
      }

      const run = await daemon.runNext();
      if (!run.ok) {
        sendJson(res, 502, { ok: false, reason: run.reason || 'inference-failed', jobId: sub.job.id });
        return;
      }

      const rawText = run.job.result?.text ?? '';
      const { reply, rawActions } = parseModelReply(rawText);
      const { actions, rejected } = validateDraftActions(rawActions, controls);

      sendJson(res, 200, {
        ok: true,
        schemaVersion: SCHEMA_VERSION,
        jobId: run.job.id,
        backend: worker.backend,
        model: worker.model,
        snapshotId,
        origin,
        reply,
        actions,
        rejectedCount: rejected.length,
        metrics: run.metrics,
      });
      return;
    }

    sendJson(res, 404, { ok: false, reason: 'not-found' });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });

  const addr = server.address();
  return {
    host,
    port: addr.port,
    origin: `http://${host}:${addr.port}`,
    token,
    daemon,
    async close() {
      await new Promise(resolve => server.close(resolve));
      daemon.close();
    },
  };
}

// CLI entry point:
//   node packages/daemon/server.mjs --model qwen2.5-coder:1.5b-base
//   node packages/daemon/server.mjs --fake
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const flagValue = name => {
    const idx = args.indexOf(name);
    return idx !== -1 ? args[idx + 1] : undefined;
  };
  const useFake = args.includes('--fake');
  const model = flagValue('--model') ?? 'phi3:latest';
  const port = Number(flagValue('--port') ?? DEFAULT_COORDINATOR_PORT);
  const dbPath = flagValue('--db') ?? ':memory:';
  const token = process.env.MIND_IO_TOKEN || randomBytes(24).toString('hex');

  const worker = useFake
    ? createFakeWorker()
    : createOllamaWorker(createOllamaAdapter({ model }));

  const srv = await createCoordinatorServer({ dbPath, port, token, worker });
  const probe = await worker.probe();
  console.log('Mind IO local coordinator ready');
  console.log(`URL:     ${srv.origin}`);
  console.log(`Backend: ${worker.backend} (${worker.model}, ready=${probe.ready})`);
  console.log(`Token:   ${srv.token}`);
  console.log('Paste this token into the Mind IO Chrome side panel -> Connection.');

  const shutdown = async () => {
    await srv.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
