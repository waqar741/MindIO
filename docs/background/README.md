# Earlier research and requirements

These historical notes predate the Mind IO dashboard and Chrome prototype. Refer to the root README for current status. The original master brief is preserved; follow the current local-only boundaries and use a separate private integration environment before connecting real laptops. The later reference PDF is deliberately not bundled.

Relevant lessons from the later reference architecture: assign whole inference jobs to individual workers, stream the result, and measure connection round-trip, queue wait, first nonempty token, and actual generation speed separately. Do not count stream fragments as tokens. Do not copy the external network, endpoints, credentials, reset instructions, or an automatic cloud fallback.
