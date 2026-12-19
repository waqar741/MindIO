# Mind IO repository shape and request path

The [supervised Chrome agent](../apps/chrome-extension/agent/README.md) is an independent MV3 build. Its service worker enforces task scope, calls a user-selected provider directly and has no connection to the dashboard or daemon. The coordinator flow below describes the separate deployment architecture.

- `apps/dashboard/app/` and `apps/dashboard/components/`: Next.js static-export UI. Chat-style AppShell, demo run history and composer, run timeline, and fleet drawer. Browser memory only; text is not recorded, persisted, or sent anywhere. A prompt edits a simulation, not an LLM request. The production Vercel view will be read-only; never connect it directly to Ollama.
- `packages/router/`: existing pure routing core with tests. Separate from the browser. Checks approved model, workload, context, workspace, roles, liveness and strict local/pinned routes before returning assign, queue or abstain.
- `packages/transport/`: new persistent transport test harness. One loopback socket streams framed chunks tagged with run and attempt IDs, verifies timing, and fails a job on disconnect instead of silently rerunning. Same machine and process, synthetic inputs only. It is **not** an authenticated remote service and is not imported by the site.
- Pending: a local coordinator process with a durable transactional queue, worker identities/revocation, authenticated private transport, model adapters and a status-only publishing service. No persistent job state, actual Ollama or remote pairing is implemented here.

## Target fast path
1. Local composer → main daemon. In one durable transaction, validate the versioned task contract and deduplicate the request. Check workspace, capabilities, approved destinations, data sensitivity, and side-effect permission outside the model.
2. Main uses recent worker heartbeats and the router to choose an eligible worker. Atomically claim the job with a unique attempt and lease. Do not perform a fresh model status probe for every dispatch.
3. Main dispatches via an already-open authenticated stream over a restricted Tailscale connection. Approved workers open the connection to Main. The Main worker listener is private and separate from the local loopback UI and raw Ollama. Keep TLS/application authentication and explicit per-device access separate from network reachability. Ollama remains loopback on each worker.
4. The worker checks eligibility again, including Local Busy, then streams output with the signed-in device identity, attempt ID and chunk sequence. Main accepts data only for the current lease and deduplicates completion.
5. Read-only jobs may be retried after lease expiry within a bounded policy; stale output is rejected. Uncertain writes must reconcile with the external system rather than replay. Reconnect restores durable state. If no approved worker qualifies, the job queues.
6. Main can publish authenticated, redacted **status snapshots** to a separately protected Vercel dashboard. Use opaque identifiers and allowlisted fields only. Never send model prompts, file names, screenshots, raw exceptions or results by default. Signed-in human dashboard access and machine upload credentials are separate. Polling this view does not poll the job queue.

## Timing and safety
Measure time from dispatch to worker acknowledgement, first chunk and completion with monotonic clocks. Also record queue wait, model load and inference; don't attribute model startup to network delay. Under 200 ms of dispatch overhead for small jobs on a healthy direct link is a test target, not a claim. Existing loopback transport tests do not predict remote Windows latency.

Next live gate: one Main and one Worker, isolated access policy, a synthetic read-only job, direct-vs-relayed evidence, revoke test, disconnect/recovery and stale attempt rejection; then add a second worker. Confirm an existing broad Tailscale rule isn't still granting access. Don't expose the loopback pilot or publish any real project status before live authentication and privacy checks.
