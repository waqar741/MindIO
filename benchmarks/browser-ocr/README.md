# Local Worker Mesh — Phase 1 benchmark
A local, repeatable test bench for the browser, model and OCR choices in the Worker Mesh project. The browser opens synthetic fixtures only; no real sessions, credentials, cloud APIs, extension permissions, or mesh ports are involved. The hosted dashboard and distributed executor are not included.

## Windows quick start (PowerShell)
Extract the ZIP into a new folder, open PowerShell in the folder containing package.json, and run:

```powershell
node --version
npm.cmd ci
npm.cmd run setup:browser
npm.cmd test
npm.cmd run bench
```

Node 22 or newer is required. If the Chromium download is unavailable and Chrome is already installed, set `$env:BROWSER_EXE = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"` (check the actual path) and rerun. Do not disable the browser sandbox on your PC. The harness uses two temporary loopback origins to test frame boundaries and aborts browser requests to any other origin.

Tesseract with the English language pack is optional; install it separately and add it to PATH, or set `$env:TESSERACT_EXE` to its executable. Without it, browser tests run normally and the OCR rows say `not_installed`.

## Compare your installed local models
Ollama must already be running on 127.0.0.1:11434. From PowerShell (not at the Ollama interactive `>>>` prompt):

```powershell
ollama list
npm.cmd run bench:models -- qwen3:4b-instruct
```

If the daemon isn't running, start the Ollama desktop app, or run `ollama serve` in a second terminal if the app is not already using the port. Pass additional exact installed tags, separated by spaces. The benchmark never downloads a model or sends prompts to cloud APIs or other machines. It deduplicates matching installed model digests, runs serially, records load/response time and token rate, then requests unload before the next model. Avoid running it alongside work: it can use CPU and may unload the named model. `MESH_MODEL_RUNS` accepts 1–3 repeats. Browser, code and SEO lanes use separate answer keys. The coding lane checks reasoning on known cases, not independently generated working software.

To compare locally installed GLM-OCR (and other tested image-capable Ollama tags), run the browser bench first to generate the same images:

```powershell
$env:MESH_VISION_MODELS = "glm-ocr:q8_0"
npm.cmd run bench:models -- glm-ocr:q8_0
```

Only tags explicitly marked in MESH_VISION_MODELS receive the synthetic images. GLM text output is not treated as click coordinates. Each output is measured against labeled fixture text, not an LLM judge.

## Run a second conventional OCR engine
Use a local Python venv. RapidOCR 3.10.1 uses its default PP-OCRv6 detection and recognition config; the first setup may download OCR assets. Separate first-start cost from per-image latency.

```powershell
py -m venv .venv
.venv\Scripts\python.exe -m pip install "rapidocr==3.10.1" onnxruntime psutil
.venv\Scripts\python.exe src/rapid-bench.py --runs 3
```

Outputs: `results/benchmark.json`, `results/truth.json`, fixture PNGs, and optional `model-benchmark.json` / `rapid-benchmark.json`. An OCR engine that cannot identify a target does not receive coordinate credit. Report CER/WER (lower is better), target hits/error in pixels, latency, and memory separately. Tesseract memory is a sampled Linux child high-water mark; RapidOCR reports process RSS after each extraction and peak working set when exposed. These memory measurements are not interchangeable. Raw OCR numbers include differing startup scopes, so do not claim speedups directly.

## Project layout
- `fixtures/`: synthetic local sites, including two distinct origins.
- `src/`: fixture server, DOM checks, OCR scoring and local-model runner.
- `tests/`: unit and loopback tests.
- `docs/`: benchmark selection and phase gates.
- `verified-results/`: cloud test evidence, not Windows-laptop measurements.
