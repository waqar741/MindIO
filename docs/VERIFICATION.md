# Mind IO bundle checks
- Dashboard: the rebuilt static export has the Mind IO title. Chromium passed run simulation, offline queue, search, keyboard submit, responsive widths 320–2560 px, mobile navigation and the fleet dialog, with no external requests or browser errors.
- Repository tests: 22 passed (dashboard 3, routing 12, loopback transport 3, extension 4).
- Extension: manifest, path, safe action and script checks passed. Browser toolbar gesture and production installation are not certified by the unit tests.
- Real laptop pairing, authenticated network transport, model calls, feedback capture, Vercel deployment, and Chrome Web Store publication were not performed.
