import net from 'node:net';
import { once } from 'node:events';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const HOST = '127.0.0.1';
const MAX_LINE = 8192;
const fixtures = Object.freeze({ hello: ['Synthetic ', 'worker ', 'ready.'], route: ['Direct ', 'dispatch ', 'example.'] });
const validId = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);
const same = (message, job) => message.runId === job.runId && message.attempt === job.attempt;
const write = (socket, data) => socket.write(JSON.stringify(data) + '\n');
const immediate = () => new Promise(resolve => setImmediate(resolve));

function frames(socket, handle) {
  let buf = '';
  socket.setEncoding('utf8');
  socket.on('data', chunk => {
    buf += chunk;
    try {
      let end;
      while (!socket.destroyed && (end = buf.indexOf('\n')) !== -1) {
        if (Buffer.byteLength(buf.slice(0, end)) > MAX_LINE) throw new Error('frame too large');
        const frame = JSON.parse(buf.slice(0, end));
        buf = buf.slice(end + 1);
        if (!frame || typeof frame !== 'object' || Array.isArray(frame)) throw new Error('invalid frame');
        handle(frame);
      }
      if (Buffer.byteLength(buf) > MAX_LINE) throw new Error('frame too large');
    } catch { socket.destroy(); }
  });
  socket.on('error', () => {}); // The close event rejects/detaches this connection.
}

function startWorker(port, key) {
  const socket = net.createConnection({ host: HOST, port });
  socket.setNoDelay(true);
  socket.once('connect', () => write(socket, { type: 'hello', key }));
  let busy = false;
  frames(socket, message => {
    if (message.type !== 'job' || busy || !validId(message.runId) ||
        !Number.isSafeInteger(message.attempt) || message.attempt < 1 ||
        !Object.hasOwn(fixtures, message.fixture)) return socket.destroy();
    busy = true;
    const { runId, attempt } = message;
    const work = async () => {
      for (const [seq, chunk] of fixtures[message.fixture].entries()) {
        await immediate(); // Model-free stand-in for a streaming fragment.
        if (socket.destroyed) return;
        write(socket, { type: 'chunk', runId, attempt, seq, chunk });
      }
      busy = false;
      write(socket, { type: 'done', runId, attempt });
    };
    void work().catch(() => socket.destroy());
  });
  return socket;
}

export async function createLoopbackPilot({ timeoutMs = 1500 } = {}) {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 10 || timeoutMs > 10_000) throw new RangeError('timeout');
  const key = randomBytes(32).toString('hex');
  const connections = new Set();
  let workerLink, pending, connectionCount = 0, closed = false;
  let ready;
  const paired = new Promise(resolve => { ready = resolve; });
  const finish = (error, result) => {
    if (!pending) return;
    const { timer, resolve, reject } = pending;
    pending = undefined;
    clearTimeout(timer);
    if (error) reject(error);
    else resolve(result);
  };
  const server = net.createServer(link => {
    if (connections.size >= 1 || closed) return link.destroy();
    connections.add(link);
    link.setNoDelay(true);
    const handshake = setTimeout(() => link.destroy(), timeoutMs);
    frames(link, m => {
      if (workerLink !== link) {
        if (m.type !== 'hello' || typeof m.key !== 'string' ||
            Buffer.byteLength(m.key) !== key.length ||
            !timingSafeEqual(Buffer.from(m.key), Buffer.from(key))) return link.destroy();
        clearTimeout(handshake);
        workerLink = link;
        connectionCount += 1;
        ready();
        return;
      }
      if (!pending || !same(m, pending)) return; // Fence delayed frames from another attempt.
      if (m.type === 'chunk') {
        if (m.seq !== pending.chunks.length || typeof m.chunk !== 'string' || m.chunk.length > 1024 ||
            pending.chunks.length >= 16) return link.destroy();
        pending.firstMs ??= performance.now() - pending.started;
        pending.chunks.push(m.chunk);
        pending.onChunk?.(m.chunk);
      } else if (m.type === 'done' && pending.chunks.length) {
        finish(null, { runId: m.runId, attempt: m.attempt, chunks: pending.chunks.slice(),
          firstMs: pending.firstMs, totalMs: performance.now() - pending.started });
      } else link.destroy();
    });
    link.once('close', () => {
      clearTimeout(handshake);
      connections.delete(link);
      if (workerLink === link) {
        workerLink = undefined;
        finish(new Error('worker disconnected; not retried'));
      }
    });
  });
  server.listen(0, HOST);
  await once(server, 'listening');
  const { port } = server.address();
  const worker = startWorker(port, key);
  let startupTimer;
  try {
    await Promise.race([paired, new Promise((_, reject) => {
      startupTimer = setTimeout(() => reject(new Error('worker pairing timed out')), timeoutMs);
    })]);
  } catch (error) {
    worker.destroy();
    for (const socket of connections) socket.destroy();
    server.close();
    throw error;
  } finally { clearTimeout(startupTimer); }

  return {
    get connectionCount() { return connectionCount; },
    get address() { return { host: HOST, port }; },
    dispatch({ runId, attempt, fixture } = {}, onChunk) {
      if (!validId(runId) || !Number.isSafeInteger(attempt) || attempt < 1 || !Object.hasOwn(fixtures, fixture))
        return Promise.reject(new Error('invalid synthetic task'));
      if (closed || !workerLink || workerLink.destroyed)
        return Promise.reject(new Error('worker unavailable'));
      if (pending) return Promise.reject(new Error('worker already has an active job'));
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          finish(new Error('worker timed out; not retried'));
          workerLink?.destroy();
        }, timeoutMs);
        pending = { runId, attempt, onChunk, started: performance.now(), chunks: [], timer, resolve, reject };
        write(workerLink, { type: 'job', runId, attempt, fixture });
      });
    },
    disconnectWorker() { worker.destroy(); },
    async close() {
      if (closed) return;
      closed = true;
      finish(new Error('pilot closed; not retried'));
      worker.destroy();
      for (const socket of connections) socket.destroy();
      await new Promise(resolve => server.close(resolve));
    }
  };
}
