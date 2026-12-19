# Mind IO

One project in one ZIP, with two separate installation targets. **The dashboard and Chrome extension are early pilots, not a connected remote-worker product yet.**

| Folder | What's inside | Where it runs |
| --- | --- | --- |
| `apps/dashboard` | Next.js dashboard source and built static preview. Simulated run history, task timeline, fleet panel and offline queue. | Run locally or import this folder as the Vercel root. The public preview uses synthetic data only. |
| `apps/chrome-extension` | Manifest V3 inspection pilot and supervised browser agent. | For the new agent, load `apps/chrome-extension/agent/dist`. The parent folder contains the pilot. |
| `packages/router` | Tested worker-selection logic. | Future Main coordinator, not the browser. |
| `packages/transport` | Loopback-only persistent dispatch and streaming proof. | Tests on Main; not a remote worker service. |

## Try the dashboard
From `apps/dashboard`, run `npm ci` then `npm run dev` with Node 22+. For a quick look at the included build instead, run `python -m http.server 4173 --bind 127.0.0.1 --directory out` and open `http://127.0.0.1:4173`. To host the demo on Vercel, use the separate Mind IO repo with **Root Directory** set to `apps/dashboard`. No secrets or model URLs are required for this demo.

## Try the Mind IO agent
Use **Load unpacked** on `apps/chrome-extension/agent/dist`. See the [agent guide](apps/chrome-extension/agent/README.md) for setup, architecture, permissions, tests and release gaps. The agent talks directly to the chosen provider. It does not use the dashboard or coordinator.

## Try the original Chrome pilot
Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and pick `apps/chrome-extension` (the folder with `manifest.json`). Use it on an ordinary test page, not on a Chrome internal page, the Web Store, or a sensitive account. Then click the Mind IO toolbar icon on the test tab. Select Inspect tab or Highlight controls in the sidebar. The extension does not need a Vercel login or interact with the demo's data.

## How the pieces will connect
The browser side panel and local composer will use the local coordinator; the coordinator decides scope, permissions, job ownership and retry. Approved laptops connect via restricted Tailscale and run their own models on loopback. The authenticated Vercel view will receive redacted status only. **No live bridge, pairing, model runtime, queue persistence or Vercel authentication is shipped in this ZIP.** Don't deploy a real status publisher or expose the loopback test service without those protections.

Read [Architecture](docs/ARCHITECTURE.md) for request flow and release gates. Neither the original UI repo nor any Vercel or Chrome Web Store listing was changed.

## Benchmarks and project context
`benchmarks/browser-ocr` contains the earlier fixture suite and raw OCR evidence; `benchmarks/cloud-llm` contains the two cloud CPU runs and comparison harness. The historical original brief and decisions are in `docs/background`. Results are not claims about your Windows laptops.

**For the next agent:** read [AGENTS.md](AGENTS.md) for the tested state, exact next slice and production gates.
