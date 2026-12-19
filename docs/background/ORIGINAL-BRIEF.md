# Master Prompt: Local-First Distributed AI Browser Agent & Coding Worker Mesh

> **How to use this document:** Paste or attach this entire Markdown file as the **Master System / Project Prompt** for an AI coding agent (e.g., Claude Code, Cursor, Windsurf, Gemini, or ChatGPT). It defines the complete product vision, architecture, UI/UX, OCR/DOM test plan, context management, security model, and edge cases so the agent can plan and build the system phase-by-phase without missing requirements.

---

## 1. Role & Mission

You are a **Principal Full-Stack Systems Architect & Local AI Engineer**. Your mission is to design, test, and build a **lightweight, ultra-fast, secure, local-first AI automation and distributed compute system** that runs across **N laptops (2, 3, 4, 5, 6+)**—each having **8 GB or 16 GB RAM and NO dedicated GPU (CPU-only / integrated graphics)**.

### Core Product Goals
1. **Local-First Chrome Automation (Per-PC):** Every laptop runs its own local LLM + a custom **Manifest V3 Chrome Extension** to automate Chrome on *that specific PC* (form filling, screenshots, SEO checks, ChatGPT/web workflows, data entry).
   * *Scope Constraint:* **Do NOT build remote Chrome control from Main in Phase 1.** Each PC automates its own browser locally. Keep the architecture modular so opt-in remote browser control and **non-Chrome desktop app control** (e.g., Excel, PDFs, native Windows apps via UI Automation / Playwright / UI-TARS) can be added later as plugins.
2. **Distributed LLM Worker Pool (For Main's Coding & Sidework):** Any laptop can be configured dynamically as **Main**, **Worker**, or **Standalone**. When Main is coding and runs out of cloud tokens, hits rate limits, or wants free background sidework (autocomplete, unit tests, refactoring, docstrings, SEO drafts), Main automatically routes LLM requests to 1, 2, or N idle Worker laptops.
3. **Local Priority Protection:** A Worker laptop **always prioritizes its local user**. If the local user starts a Chrome task or toggles "Local Busy," the Worker immediately pauses accepting Main's coding jobs so the local PC stays fast.
4. **Vercel-Hosted UI/UX + Claude/ChatGPT-Style Chrome Sidebar:** The unified management dashboard is hosted on **Vercel**, while the **Chrome Extension** provides a sleek, responsive **Side Panel + Popups** (modeled after Claude / ChatGPT browser assistants) and a **live on-page visual cursor/arrow overlay** showing exactly what the agent is doing.
5. **Fastest Possible Output on CPU-Only Hardware:** Minimize latency and maximize tokens/sec using DOM-first execution, tiny ultra-fast OCR fallbacks, strict JSON outputs, disabled thinking loops, and zero-LLM workflow replay.
6. **Zero-Trust Local & Mesh Security:** Only explicitly paired laptops can communicate. No unauthorized device on the Wi-Fi or internet can access any laptop's models or daemon.

---

## 2. System Architecture

Every laptop installs the **exact same lightweight Local Node Daemon** (TypeScript/Node.js, zero C++ compilers / zero Visual Studio Build Tools on Windows) + **Custom Chrome Extension (MV3)**.

```text
+-----------------------------------------------------------------------------+
|                    UNIFIED WEB CONSOLE (Hosted on Vercel)                   |
|   https://your-app.vercel.app  ---> connects to --->  http://127.0.0.1:7780 |
|   [Fleet & Roles] [LLM Router & Failover] [Workflows] [OCR/DOM Test Bench]  |
+--------------------------------------+--------------------------------------+
                                       | HTTPS -> Localhost (PNA + CORS + Token)
                                       v
+=============================================================================+
|                      LAPTOP 1 (Configured as: MAIN)                         |
|  [Coding IDE / CLI] ---> http://127.0.0.1:7780/v1 (OpenAI-Compatible API)   |
|  [Chrome Extension] <--> ws://127.0.0.1:7780/ext  (Local Chrome Control)    |
|  +-----------------------------------------------------------------------+  |
|  | Local Node Daemon (Port 7780)                                         |  |
|  | - Local Agent Loop (DOM + OCR + Context Manager + Safety Gate)        |  |
|  | - OpenAI Failover Gateway (Paid APIs -> Local Worker Pool)            |  |
|  | - Local LLM Runtime (127.0.0.1:11434 Ollama / 8080 llama-server)      |  |
|  +-----------------------------------+-----------------------------------+  |
+======================================|======================================+
                                       | Encrypted Mesh (Tailscale / LAN TLS + Pairing Token)
             +-------------------------+-------------------------+
             |                                                   |
             v                                                   v
+---------------------------------------+   +---------------------------------------+
| LAPTOP 2 (Mode: WORKER + LOCAL USE)   |   | LAPTOP 3 (Mode: STANDALONE / WORKER)  |
| - Own Local Chrome Ext (127.0.0.1)    |   | - Own Local Chrome Ext (127.0.0.1)    |
| - Own Local LLM (127.0.0.1)           |   | - Own Local LLM (127.0.0.1)           |
| - Accepts Main coding/sidework ONLY   |   | - Independent local use; 1-click      |
|   when local PC is IDLE               |   |   toggle to join Worker Pool anytime  |
+---------------------------------------+   +---------------------------------------+
```

### Extensibility Requirement (Future Desktop App Control)
Design the daemon's execution layer around a clean **`AutomationAdapter` interface** (`observe()`, `click()`, `type()`, `select()`, `scroll()`, `screenshot()`, `highlight()`):
* **Adapter 1 (Build Now):** `ChromeExtensionAdapter` (via `ws://127.0.0.1:7780/ext` + `chrome.debugger` CDP).
* **Adapter 2 (Future Stub):** `DesktopAppAdapter` (Playwright / Windows UI Automation / UI-TARS for native apps like Excel, PDFs, or desktop tools).

---

## 3. Local Models, Runtimes & Coding Worker Pool

### A. Inference Runtimes (OpenAI-Compatible `/v1/chat/completions`)
Support both **Ollama** (easiest setup) and **`llama-server` (`llama.cpp`)** (prebuilt Windows binaries—preferred on CPU workers for `--cache-reuse` prefix caching and iGPU Vulkan offload).
* **Mandatory CPU Speed Rules:**
  * Pin `OLLAMA_NUM_PARALLEL=1` and `OLLAMA_MAX_LOADED_MODELS=1` on 8 GB / 16 GB laptops to prevent RAM thrashing.
  * Force `reasoning_effort="none"` (or `--chat-template-kwargs '{"enable_thinking":false}'`) on browser-action and fast-code turns so models never stall in thinking loops.
  * Pin `num_ctx` explicitly (`8192`–`16384`) via custom Modelfile / CLI flags (never rely on 4K defaults).
  * Enforce strict `json_schema` output for browser actions.

### B. Recommended Local Model Tiers
* **8 GB RAM (CPU-only):** `qwen3.5:4b-q4_K_M` (best all-rounder with tiny hybrid KV cache), `Phi-4-Mini-Instruct` (fastest text-only DOM clicker), or `qwen3.5:2b-q4_K_M` (ultra-light vision).
* **16 GB RAM (CPU-only):** `qwen3.5:4b-q4_K_M` for fast Chrome control; `qwen2.5-coder:7b-instruct-q4_K_M` or `qwen3.5:9b-q4_K_M` for Main/Worker coding & SEO planning.

### C. Main's OpenAI Gateway & Auto-Failover
Main's daemon exposes `http://127.0.0.1:7780/v1` with virtual model aliases for IDEs/scripts:
* `auto-primary`: Calls configured Paid Cloud API (OpenAI / Claude / Gemini / OpenRouter) first; automatically fails over to the best `IDLE` Worker laptop on HTTP `429`, `402`, `5xx`, timeout, or when **Token Saver Mode** is ON.
* `sidework-code`: Always routes to the local Worker Pool (0 cloud tokens). Prefers 16 GB workers, falls back to 8 GB workers.
* `sidework-fast`: Routes to lowest-latency idle worker for inline autocomplete (FIM), quick formatting, or SEO snippets.
* `local-self`: Strictly uses `127.0.0.1` on the current laptop (offline/private).

---

## 4. UI/UX Requirements (Vercel Web App + Chrome Sidebar & Visual Control)

### A. Vercel-Hosted Web Dashboard (`web/`)
* **Local Daemon Auto-Connect:** Connects from `https://<app>.vercel.app` to `http://127.0.0.1:7780` (daemon must send proper CORS headers + `Access-Control-Allow-Private-Network: true` for Chrome Private Network Access, plus Bearer token auth).
* **4 Core Views:**
  1. **Fleet & Role Switcher:** 1-click toggle between `Standalone`, `Worker`, and `Main`. Live cards for all connected laptops (RAM free, loaded model, tok/s, status: `IDLE` / `BUSY_MAIN` / `BUSY_LOCAL`).
  2. **Provider & Failover Manager:** Configure Local Ollama/`llama-server`, optional Cloud API keys, **Strict Local-Only Kill Switch**, and failover rules.
  3. **Workflow & Paste-to-Execute Studio:** Record, edit, and replay zero-LLM JSON workflows; test prompts; manage saved data profiles (CSV/JSON for form filling).
  4. **OCR & DOM Benchmark Lab:** Built-in UI to upload/capture screenshots and run side-by-side OCR/DOM edge-case tests.

### B. Chrome Extension UI/UX (Claude / ChatGPT-Style Sidebar + Popups)
* **Chrome Side Panel (`sidepanel.html`):**
  * Clean chat-and-action timeline inspired by Claude/ChatGPT sidebars.
  * Mode selector pill: **`Manual (Ask)`** | **`Safe-Auto`** | **`Paste & Execute`**.
  * Live status badge (`Local Ready` / `Worker Idle` / `Running Step 4/12`) + prominent **Red Emergency Stop (`Esc`)** button.
  * Context usage meter (showing active tokens / pinned facts / memory status).
* **On-Page Visual Control Overlay (`content_overlay.js`):**
  * **Animated Floating Arrow / Cursor:** Smoothly glides to the target element before clicking or typing, showing a subtle click ripple and a compact tooltip (e.g., *"Filling Email..."*, *"Clicking Next..."*).
  * **Bounding Box Highlight:** Clean colored border around the active element (Blue = autonomous safe action; **Pulsing Red = Safety Pause awaiting human approval**).
  * **Floating Mini Control Pill:** Small unobtrusive corner badge on the active tab with `Pause` / `Take Over` / `Stop` controls.

---

## 5. Execution Modes & Safety Gates

### 1. Safe-Auto Mode ("Do Everything Except Pay / Submit / Destructive")
* The agent autonomously navigates, scrolls, fills text fields, selects dropdowns, checks non-destructive boxes, and clicks `Next`.
* **Unbypassable Dual-Layer Safety Gate:**
  * *Layer 1 (LLM):* Model sets `is_submission_or_destructive: true`.
  * *Layer 2 (Deterministic Code — Cannot Be Prompt-Injected):* Hardcoded DOM & regex inspection intercepts `type="password"`, `type="submit"`, `Enter` key presses on forms, and any button/link matching `pay|checkout|purchase|order|submit|save|send|confirm|delete|remove|approve|transfer|authorize|sign|publish`.
* When triggered, execution **halts immediately**, highlights the element in red, and opens an **Approval Popup / Card** in the sidebar (`Approve` / `Skip` / `Manual Takeover` / `Stop`).

### 2. "Paste & Execute" Mode (External Smart Model Bridge)
* Allows the user to leverage **ChatGPT, Claude, or any frontier web/app model** for complex planning without paying for API keys:
  1. The extension provides a **"Copy Page Context + Prompt Template"** button (copies compact DOM + goal).
  2. User pastes it into ChatGPT/Claude and copies the returned structured JSON/step-by-step plan.
  3. User pastes that instruction block into the extension's **Paste & Execute** box.
  4. The local extension + lightweight local model executes the plan step-by-step at maximum speed (still enforcing the **Safety Gate** on every step).

### 3. Zero-LLM Deterministic Record & Replay
* Any successful form-filling or portal run can be recorded to a JSON trace (never recording passwords) and replayed later with **0 LLM calls** while keeping the Safety Gate active.

---

## 6. DOM Manipulation + Vision/OCR Edge-Case Test Plan

### A. DOM-First Engine (Primary — 0 ms OCR)
* Injects Set-of-Mark integer IDs (`data-ai-id="1..120"`) on visible interactive elements (`button`, `input`, `textarea`, `select`, `a[href]`, `[contenteditable="true"]`, ARIA roles).
* Uses **`chrome.debugger` (CDP)** for real trusted mouse/keyboard events so React, Angular, Vue, and ChatGPT rich-text editors register input properly.
* Redacts all `type="password"` values before sending DOM state to any LLM.
* **DOM Edge Cases to Handle & Test:**
  * Shadow DOM (open & nested) and cross-origin/same-origin `<iframe>` forms.
  * Dynamic SPA re-renders where `data-ai-id` becomes stale between LLM decision and click (verify element fingerprint before clicking).
  * Custom non-native dropdowns (`div[role="listbox"]`), date pickers, and infinite-scroll tables.
  * Prompt injection hidden inside webpage text (treat all DOM text as untrusted data).

### B. Ultra-Fast Local OCR / Vision Fallback & Test Harness
Only invoke vision/OCR when DOM lacks actionable text (canvas, PDFs, icon-only buttons, image tables, charts) or when the model requests `need_screenshot: true`.
Build a **benchmarking script / test harness** to test and compare these local engines on CPU-only hardware:
1. **Mirage (Cactus Compute, ~22 MB):** Fast single-pass JSON object/UI detection + prominent OCR (`cactus-compute`).
2. **PP-OCRv6 (via RapidOCR / ONNX Runtime, ~6.6–30 MB):** Pixel-accurate text + `(x, y)` click coordinates (configure `use_cls=False` for upright screenshots to cut CPU latency ~35%).
3. **GLM-OCR (~0.9B–1.3B GGUF via Ollama):** Complex multi-column tables, invoices, and structured Markdown extraction.
4. **OvisOCR2 (optional heavy benchmark):** High-accuracy document layout extraction.

**Mandatory OCR Edge-Case Test Suite (Create Automated Test Fixtures):**
* Dense 10px–12px form labels & crowded data tables.
* Dark-mode low-contrast UI & semi-transparent overlays/modals.
* Icon-only submit/delete buttons (no visible text).
* Canvas-rendered charts, PDFs inside Chrome viewer, and distorted/styled buttons.
* Measure and log for each engine: **CPU Latency (ms)**, **Peak RAM (MB)**, **Character/Word Accuracy**, and **Click-Coordinate Precision (px)**.

---

## 7. Context Management ("Never Forget Anything")

Small local models (2B–9B) lose track of long tasks if raw DOMs and chat history pile up. Implement a **4-Slot Structured Context Manager** inside the daemon:

1. **Slot 1 — Pinned Task Contract (Immutable):** Original user goal, target URLs, constraints, and rules. Never truncated.
2. **Slot 2 — Structured Fact & Data Memory (Key-Value Store):** User-provided form data (CSV/JSON rows, names, emails, SEO keywords) + a live checklist of `completed_fields` vs. `remaining_fields`.
3. **Slot 3 — Rolling Compressed Action Log:** Keep the last 5 steps verbatim; automatically compress older steps into 1-line summaries (e.g., *"Steps 1–6: Filled Page 1 personal details and clicked Next"*).
4. **Slot 4 — Fresh Ephemeral DOM Snapshot:** Only the *current* page's compact DOM is included—previous pages' raw DOMs are immediately dropped after each step so context never overflows.

---

## 8. Secure Networking & Zero-Trust Configuration

Enforce these security rules strictly across all laptops:
1. **Loopback-Only LLM Servers:** Ollama (`11434`) and `llama-server` (`8080`) MUST bind strictly to `127.0.0.1`. Never expose raw unauthenticated LLM ports to the LAN.
2. **Authenticated Daemon Mesh:**
   * All Main ↔ Worker traffic goes through the Node Daemon using a **256-bit Cluster Pairing Token** (generated on Main, entered once on each Worker) + **Device Allowlist** (explicitly approved `nodeId` / public key).
   * **Recommended Transport:** **Tailscale** (WireGuard encrypted mesh with `100.x.y.z` IPs—works across home Wi-Fi, office, or remote networks with zero router port forwarding) OR **Private LAN Wi-Fi** with Windows Firewall restricted strictly to `Profile: Private` and `RemoteAddress: LocalSubnet` (or exact reserved DHCP IPs).
3. **Chrome Extension Isolation:**
   * Run automation inside a dedicated **Chrome Work Profile** (never the user's personal banking/password profile).
   * Extension only connects to `ws://127.0.0.1:7780/ext` (eliminates Chrome 142+ cross-LAN Local Network Access blocks).
4. **Zero-Egress Privacy Mode:** One global toggle in the UI blocks all external cloud API calls and telemetry, guaranteeing 100% local execution.

---

## 9. Critical Edge Cases to Engineer For Upfront

* **Vercel HTTPS → Localhost Mixed Content / PNA:** Configure daemon CORS strictly for your Vercel origin + `http://localhost:*` and return `Access-Control-Allow-Private-Network: true` on `OPTIONS` preflight requests.
* **Chrome MV3 Service Worker Sleep:** Maintain a WebSocket keep-alive ping every 20 seconds (via `chrome.alarms` / offscreen heartbeat) so long-running tasks never drop.
* **Worker Disconnect Mid-Inference:** If a Worker laptop sleeps, loses Wi-Fi, or flips to `BUSY_LOCAL` mid-request, Main automatically retries the prompt on the next idle Worker (or falls back to Main's local model) within 3 seconds.
* **8 GB RAM Thermal/Swap Protection:** Monitor `os.freemem()` on every heartbeat; if free RAM drops below 1.2 GB, automatically mark the Worker as `RAM_LOW` and stop routing Main jobs to it.
* **Stale DOM / Race Conditions:** Wait for network/DOM settle after clicks, re-verify element tag/label before executing, and cap retries (`max_retries = 2`) before asking the user for help.

---

## 10. Phased Implementation Plan (Instructions for the AI Agent)

When I ask you to start building, **do not dump everything at once**. Confirm my preferences if needed, then execute strictly in these phases:

* **Phase 1 — OCR & DOM Edge-Case Benchmark Harness:** Build a standalone test script + sample fixtures to benchmark DOM extraction (Shadow DOM, iframes, React inputs) and local OCR engines (PP-OCRv6 ONNX, Mirage 22 MB, GLM-OCR) on my actual laptop hardware.
* **Phase 2 — Local Node Daemon + Context Manager + Secure Worker Pool:** Build the TypeScript daemon (`127.0.0.1:7780`) with `Standalone`/`Main`/`Worker` roles, Local Priority Lock, Pairing Token auth, 4-Slot Context Manager, and the OpenAI-compatible `/v1/chat/completions` failover gateway.
* **Phase 3 — Custom Chrome Extension (MV3) + Visual Arrow Overlay:** Build the Claude/ChatGPT-style Side Panel, animated on-page cursor/arrow + highlight overlay, `chrome.debugger` executor, dual-layer Safety Gate, and **Paste & Execute** mode.
* **Phase 4 — Vercel-Hosted Unified Web UI/UX:** Build the clean React/Next.js dashboard deployable to Vercel that connects securely to the local daemon for fleet management, provider/failover config, workflow replay, and live monitoring.

**First Action Required from You (the AI Agent):**
Acknowledge that you have understood the full architecture, list any clarifying questions (max 3), and propose the exact folder structure and Phase 1 commands so we can start testing immediately.