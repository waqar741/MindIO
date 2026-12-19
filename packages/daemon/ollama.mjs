import { performance } from 'node:perf_hooks';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export function assertLoopbackUrl(rawUrl) {
  let parsed;
  try { parsed = new URL(rawUrl); } catch {
    throw new TypeError('invalid Ollama baseUrl');
  }
  if (parsed.protocol !== 'http:') {
    throw new Error('Ollama adapter requires plain http:// loopback URL');
  }
  if (!LOOPBACK_HOSTS.has(parsed.hostname)) {
    throw new Error(`Ollama adapter blocked non-loopback host: ${parsed.hostname}`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('Ollama adapter rejects credentials in URL');
  }
  return parsed.origin;
}

/**
 * Single-model loopback-only Ollama adapter.
 * No C++ compilation, no model downloads (/api/pull is never called), no provider fallback.
 */
export function createOllamaAdapter({
  baseUrl = 'http://127.0.0.1:11434',
  model,
  fetchImpl = globalThis.fetch,
  timeoutMs = 60_000,
  probeTimeoutMs = 3_000,
} = {}) {
  const origin = assertLoopbackUrl(baseUrl);
  if (typeof model !== 'string' || !model.trim() || !/^[a-zA-Z0-9_.:/-]{1,120}$/.test(model.trim())) {
    throw new TypeError('Ollama adapter requires exactly one valid model tag');
  }
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl must be a function');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 300_000) {
    throw new RangeError('invalid timeoutMs');
  }
  const pinnedModel = model.trim();

  async function probe({ signal } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('probe-timeout')), probeTimeoutMs);
    const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
    try {
      const res = await fetchImpl(`${origin}/api/tags`, { method: 'GET', signal: combined });
      if (!res.ok) return { ready: false, model: pinnedModel, reason: `ollama-http-${res.status}` };
      const body = await res.json();
      const models = Array.isArray(body?.models) ? body.models : [];
      const found = models.find(m => m && (m.name === pinnedModel || m.model === pinnedModel));
      if (!found) return { ready: false, model: pinnedModel, reason: 'model-not-installed' };
      const digest = typeof found.digest === 'string' && found.digest.trim()
        ? `ollama:${found.digest.slice(0, 64)}`
        : `ollama:${pinnedModel}`;
      return {
        ready: true,
        model: pinnedModel,
        digest,
        sizeBytes: Number.isSafeInteger(found.size) ? found.size : null,
      };
    } catch {
      return { ready: false, model: pinnedModel, reason: 'ollama-unreachable' };
    } finally {
      clearTimeout(timer);
    }
  }

  async function run({ prompt, system, contextTokens = 2048, maxTokens = 384, format, signal, onChunk } = {}) {
    if (typeof prompt !== 'string' || !prompt.trim()) {
      throw new TypeError('prompt must be a non-empty string');
    }
    const started = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('ollama-timeout')), timeoutMs);
    const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;

    let firstChunkMs = null;
    let loadMs = null;
    let promptEvalMs = null;
    let evalMs = null;
    let evalCount = null;
    let chunkCount = 0;

    try {
      const res = await fetchImpl(`${origin}/api/generate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: combined,
        body: JSON.stringify({
          model: pinnedModel,
          prompt,
          ...(typeof system === 'string' && system ? { system } : {}),
          ...(format === 'json' ? { format: 'json' } : {}),
          stream: true,
          options: {
            num_ctx: contextTokens,
            num_predict: maxTokens,
            temperature: 0,
          },
        }),
      });

      if (!res.ok) {
        throw new Error(`ollama-http-${res.status}`);
      }
      if (!res.body || typeof res.body.getReader !== 'function') {
        throw new Error('ollama-stream-missing');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let newline;
        while ((newline = buf.indexOf('\n')) !== -1) {
          const line = buf.slice(0, newline).trim();
          buf = buf.slice(newline + 1);
          if (!line) continue;
          const frame = JSON.parse(line);
          if (frame.error) throw new Error('ollama-runtime-error');
          if (typeof frame.response === 'string' && frame.response.length > 0) {
            firstChunkMs ??= performance.now() - started;
            chunkCount += 1;
            await onChunk?.(frame.response);
          }
          if (frame.done === true) {
            if (typeof frame.load_duration === 'number') loadMs = frame.load_duration / 1e6;
            if (typeof frame.prompt_eval_duration === 'number') promptEvalMs = frame.prompt_eval_duration / 1e6;
            if (typeof frame.eval_duration === 'number') evalMs = frame.eval_duration / 1e6;
            if (typeof frame.eval_count === 'number') evalCount = frame.eval_count;
          }
        }
      }

      const totalMs = performance.now() - started;
      return {
        chunkCount,
        metrics: {
          model: pinnedModel,
          firstChunkMs,
          loadMs,
          promptEvalMs,
          inferenceMs: evalMs,
          evalCount,
          totalMs,
        },
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    backend: 'ollama',
    origin,
    model: pinnedModel,
    probe,
    run,
  };
}
