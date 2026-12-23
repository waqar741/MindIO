# Tykdo: continuation instructions

Read the root README, then docs/ARCHITECTURE.md. This is one project with three targets: `apps/website` for the public site (read its README and DESIGN first), and the two install targets: `apps/dashboard` for Next.js/Vercel and `apps/chrome-extension` for Chrome MV3. Keep product spelling **Tykdo**. Don't start from the old MeshMind project or use its medical APIs, authentication, widgets, assets or environment files. Original Frontend-HFP was left untouched.

## What is real today
- The dashboard is an interactive static-export demo. It does not control workers or execute prompts. Real Vercel authentication and metadata ingress are not built.
- `apps/chrome-extension/agent` is the product, Tykdo 0.9.1: a working side-panel agent with its own tests. The next point is about the older pilot in the parent folder.
- The Chrome folder is an initial user-invoked inspection and highlighting pilot, not an autonomous Chrome agent and not connected to the web UI, coordinator, OCR or Ollama. Check its own README for scope and compatibility.
- The router is a pure tested eligibility decision, not a claim mechanism. The transport is a synthetic loopback proof, not a configured remote server.
- The previous Phase 1 browser/OCR and two cloud LLM measurements are in benchmarks. They do not prove performance on the user's Windows laptops. The user reported having Qwen3 4B available in Ollama; start there, don't download models silently or select final winners without a repeated target-device benchmark.

## Next mergeable slice
1. Run both apps' available checks and the root unit suites. Implement the local daemon with a durable queue and a fake inference worker first. Reuse packages/router rather than recreating eligibility. Make job claims atomic and results fenced by attempt IDs. Verify duplicate submit, disconnect, late result, lease expiry and recovery. Keep test inputs synthetic; no browser actions or live user data.
2. After the loopback integration passes, pair **Main + one allowed Worker** on separate networks with restricted Tailscale and per-device app credentials. Verify both allowed and denied routes, actual direct/relay status, sleep/reconnect, revocation, and loopback-only Ollama. Use a persistent connection for jobs. Measure time to acknowledgement, first output and finish. A queue wait and a cold model load are separate from network delay.
3. Keep the remote Vercel dashboard read-only and status-only by default. Publish only allowlisted metadata over outbound authenticated HTTPS. Test signed-out on production alias and routes. In strict local-only mode no app traffic goes to Vercel or external AI. No browser-to-laptop direct request from Vercel. Don't build a generic shell/remote Chrome endpoint.
4. Connect the side panel to a separately authenticated local coordinator only after defining message schemas and permission boundaries. Keep user gesture, tab origin, stale observation validation, emergency stop and intentional approval. Never trust model, webpage, screenshot or imported instructions as permission. Test against controlled local fixtures.
5. If both workers are offline, busy, insufficiently capable or unauthorized, queue or abstain. Only retry verified read-only jobs after lease expiry. Reconcile uncertain writes. Never silently send a private task to another destination.

## Work and report safely
No network or account changes, Git push, deployment, model downloads or commercial plan purchases without user direction. Don't expose raw model ports, bypass Windows consent, insert third-party enrollment keys, or forward the supplied reference PDF with credentials. Use a bounded retry budget, short-lived scoped credentials and redacted test outputs. Verify the actual entry point and report the command, platform, evidence and what remains untested.
