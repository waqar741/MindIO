# Worker Mesh – Phase 2 routing prototype

This folder contains a **pure routing decision**, not a worker service or Vercel deployment. It has no dependencies and never opens connections or calls models. Run with Node.js 22+:

```sh
node --test scheduler.test.mjs
```

`decideRoute(task, devices, { now, maxHeartbeatAgeMs })` returns one of:

- `assign`: eligible device and model digest. Transport is `loopback` or `paired-private`, never a public provider.
- `queue`: a valid request has no eligible device right now. For a pinned device, it does not select an alternate. Reasons are counts scoped to the request workspace.
- `abstain`: malformed state/request, duplicate device identities or a local-only/pinned-remote conflict.

Local-only means **the originating PC only**. Paired-only allows its originating PC or authorized same-workspace workers, with remote work opt-in. The policy requires a recent heartbeat, no Local Busy lock, capacity, minimum free RAM, good thermal status and a ready approved model with the requested capability and context. Selection order is approved digest priority → warm model → measured latency → free memory → stable device ID. Inputs are read-only. Timestamps are evaluated against the explicit coordinator clock; the default maximum heartbeat age is 15 seconds. Use server receipt timestamps, not a worker-supplied clock.

## Integration constraints

- Resolve the task's workspace, origin and privacy policy from the authenticated application context. Resolve device enrollment/authorization from the trusted registry; never accept self-asserted pairing or identity supplied in a heartbeat.
- Each remote attempt still needs transactional job claiming, scoped credentials, idempotent completion, fencing of late results, signed/revocable device enrollment and server-side authorization at assignment and result ingestion. A returned `assign` is not a lock and does not prevent two callers from racing.
- Each device must independently recheck Local Busy and resource limits before execution. A previous idle heartbeat is not permission to ignore the local user's current choice.
- No prompt can override privacy, authorization or cloud-spend policy. Validate a structured task contract from the master prompt and use model output only as untrusted data. No SSH, shell, cross-device Chrome control or provider fallback exists here.
- Synthetic tests are not proof of physical laptop pairing or production isolation.
