# Mind IO dashboard and architecture pilot

Adapted in a **separate working copy** after inspecting [Frontend-HFP](https://github.com/waqar741/Frontend-HFP) at `a7285db`. The responsive AppShell pattern, slate/blue design tokens, sidebar and composer experience are adapted from the reference. The old medical routes, API endpoints, login, widgets, data and env files are not included. No commit, push or deployment was made to the original repository.

## Run
Node 22+:
```sh
npm ci
npm run dev
npm test
npm run build
```
Open the localhost URL printed by Next.js. The production preview exports to `out/`. Run smoke checks with `node tests/browser-check.mjs` after building, with Playwright available or set `PLAYWRIGHT_MODULE` to its entry point. Use Playwright's installed Chromium or set `BROWSER_EXE`; keep Chromium's sandbox enabled on normal desktops.

The preview is interactive with **synthetic data** and no hardware or API connections. The transport proof and router are separate packages. They do not connect the UI to a live coordinator. Read [the architecture and boundaries](../../docs/ARCHITECTURE.md) before implementing the live backend or deploying a private Vercel console.

This ZIP includes the verified static export. To try it without npm, run `python -m http.server 4173 --bind 127.0.0.1 --directory out` from the project folder and open `http://127.0.0.1:4173`.
