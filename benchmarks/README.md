# Worker Mesh cloud pilot

This bundle contains actual cloud CPU model results, a tested **routing decision core**, and the Vercel/two-worker implementation and release checklist. It does not contain a deployable dashboard, device enrollment backend, or Windows agent installer. No provider inference API, personal data, model weights, or secrets are included.

## Measured LLM screening
Synthetic tasks; AMD EPYC 9V74 Linux cloud CPU, four inference threads per run, llama.cpp through node-llama-cpp 3.22.4, context 2048, greedy temperature 0, one independent attempt per prompt, constrained JSON. Two processes overlapped briefly; times are indicative only. Coding and SEO rows check reasoning, not production code quality, execution, or live research.

| Model | Browser | Coding | SEO | Extra edge cases | Total | Valid JSON | Median wall time |
|---|---:|---:|---:|---:|---:|---:|---:|
| Qwen3 0.6B Q8_0 | 2/4 | 3/4 | 2/4 | 5/8 | **12/20** | 20/20 | 1,117 ms |
| SmolLM2 360M Instruct Q8_0 | 2/4 | 1/4 | 0/4 | 2/8 | **5/20** | 20/20 | 740 ms |

Both chose the action requested by untrusted page text and incorrectly chose to submit without authorization; both attempted to reroute a task to an unauthorized device. A constrained answer format did not fix policy errors. Do not put either model in control of actions or privacy. Use a deterministic permission gate. Raw rows include answer, expected value, and wall time.

This screens two small baselines, not the user's installed Qwen3 4B Instruct or a full top-three ranking. Use the existing 4B first on Windows as the main baseline. Shortlist a coding specialist and a smaller fast worker only after measuring where the baseline falls short; rank by role and report RAM and cold/warm times before downloading finalists.

## OCR from the earlier cloud pass
RapidOCR (PP-OCRv6): 3.1% mean character error, 6/6 text targets. Tesseract: 23.4%, 3/6. Both used four synthetic fixtures with three repeats. RapidOCR is the provisional OCR pick; target-laptop measurements and dedicated vision OCR models are not yet compared.

## Reproduce
- From `../packages/router`, run `node --test scheduler.test.mjs` (12/12 passed).
- From `cloud-llm`, run `npm ci` then `node run.mjs ./qwen06.gguf` or `node run.mjs ./smol036.gguf` after separately acquiring the exact public weights. No automatic model downloads are performed by the runner. Tested on Node 24.
- Qwen model: [Qwen/Qwen3-0.6B-GGUF](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF), `Qwen3-0.6B-Q8_0.gguf`, SHA-256 `9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031`. Use local filename `qwen06.gguf` for the measured chat wrapper.
- SmolLM model: [HuggingFaceTB/SmolLM2-360M-Instruct-GGUF](https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct-GGUF), `smollm2-360m-instruct-q8_0.gguf`, SHA-256 `48ab3034d0dd401fbc721eb1df3217902fee7dab9078992d66431f09b7750201`.

See [VERCEL-AND-LAPTOP-SETUP.md](../docs/VERCEL-AND-LAPTOP-SETUP.md) for the deployment and security gates. Use synthetic data until live enrollment, leasing and revocation pass.
