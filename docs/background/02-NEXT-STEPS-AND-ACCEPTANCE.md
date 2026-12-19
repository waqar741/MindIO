# Pick up here: Phase 2 without restarting Phase 1

## Next mergeable slice
Build a small local inference-only Node daemon on loopback with a mock model adapter and two mock worker instances. Reuse `cloud-pilot/phase-2-router/scheduler.mjs` instead of rewriting eligibility rules. Validate a task contract before dispatch; reject unknown capabilities and disallowed destinations. Keep the four context slots separate. Add persistent job state and audit metadata with synthetic identifiers. Use a durable, atomic claim and an attempt-specific lease token; scheduler selection alone is not an atomic claim. Recheck authorization and Local Busy at admission, not just heartbeat time. Never tie ongoing execution to the dashboard connection.

Minimum state transitions: queued → leased → running → verified, failed, or cancelled. A worker can finish without being verified. A reconnect/retry must not create another operation. Distinguish lease timeout, unreadable output, auth failure, incompatible/corrupt model, and local-user busy. Use capped backoff with jitter for transient faults and a clear terminal reason. No background browser access, arbitrary remote commands, paid provider calls, or real customer payloads in this slice.

### Phase 2 acceptance
- Two idle workers contend for one synthetic job; one atomic lease only.
- Repeat completion gives an idempotent response; a late result from an expired lease cannot overwrite the new one.
- Offline, sleeping, low-memory, Local Busy, revoked and wrong-scope devices are excluded. Pinned jobs queue without rerouting. Valid work can move only to another eligible worker.
- Stop/restart daemon, refresh control view or reconnect worker during a mock job; recover state without duplicate execution. No retries for invalid policy or auth. No cloud send in Local Only.
- Provisioning tests: short-lived single-use pairing, cross-project denial, ambiguity, concurrent registration, revocation and expired-credential renewal. Until those pass use test credentials only.
- Keep the existing 9 + 12 unit checks green. List exact new tests and remaining gaps in a dated update to this bundle.

## Benchmark lane: continue when a laptop is available
1. Use `phase-1-bench`. Check version and run `ollama list`; use already installed `qwen3:4b-instruct` before asking to download anything. Run the current harness and add the eight extra edge prompts from `cloud-pilot/cloud-benchmark/run.mjs` to the Windows lane with an explicit case-version label.
2. Record exact tag, digest, quantization, RAM, context 4K/8K, p50/p95 wall time, prompt/generation timing, error/abstention, content accuracy, and schema validity. Use equivalent settings and 3 repeat runs where practical; label CPU, iGPU or provider results separately. Add executing public/synthetic code tests for the coding lane, not only multiple choice.
3. If comparison is still needed, test faster/stronger candidates by role: Qwen3.5 2B/4B as small worker candidates, Phi-4 Mini as text candidate, Qwen2.5-Coder 7B or Qwen3.5 9B only after 16 GB or measured available headroom. Verify tags before acquisition. These are candidates, not measured winners.
4. Repeat RapidOCR and Tesseract on Windows with fixed viewports at different scales. Add document/table prompts for GLM-OCR if approved and hardware permits; evaluate Mirage and OvisOCR2 separately if compatible. Compare text, boxes, time and memory; test icon/PDF separately. Don't mark a model usable just because it completes the test.
5. Pick first, second and third by demonstrated use, rather than overall score alone. Keep the final OCR pick separate. Record two exact failures driving each decision, if applicable.

## Later work
- Build the Vercel-compatible dashboard and scoped enrollment after the local daemon/queue is proven. Then test one Main + two real Windows agents across two Wi-Fi networks, verify revocation, reload, recovery and metadata-only handling. Use private staging only before user-owned deployment.
- Add the MV3 side panel and overlay with a dedicated test Chrome profile and action policy enforced by the executor. Zero-LLM replay must still validate each action against current state. Never allow external webpage instructions to expand job scope. Keep remote Chrome and native desktop adapters out of the initial release.
- Fold the original brief's four dashboard views and operations checklist into a release backlog. Mark complete only after reproduction evidence on the intended platform, not a compile or model success message.
