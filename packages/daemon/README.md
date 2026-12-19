# Mind IO local coordinator daemon

Zero-dependency local daemon slice built on Node.js 22+ (`node:sqlite` WAL queue) and `packages/router`. No C++ compilation required.

- `queue.mjs`: durable SQLite queue with atomic `BEGIN IMMEDIATE` job claiming, idempotency deduplication, bounded read-only retry, uncertain-write reconciliation (`reconcile_required`), lease expiry, startup recovery, and attempt-ID fencing.
- `ollama.mjs`: loopback-only (`http://127.0.0.1`, `localhost`, or `::1`) **single-model** Ollama HTTP adapter. Never calls `/api/pull`, never falls back to another model or external provider, and separates model load, first-chunk, and inference timings.
- `daemon.mjs`: coordinates `DurableQueue`, `packages/router` eligibility, a model-free `createFakeWorker()`, or `createOllamaWorker()`. `statusSnapshot()` returns only allowlisted opaque metadata (no prompts, outputs, or raw exceptions).

## Run tests

```sh
node --test packages/daemon/daemon.test.mjs
```

## Notes
- This slice does **not** expose a network listener, pair remote Tailscale workers, connect to Vercel, or control Chrome.
- Use `fake` mode for automated tests. For live local inference on Windows without C++ build tools, install Ollama and configure one already-installed local model tag.
