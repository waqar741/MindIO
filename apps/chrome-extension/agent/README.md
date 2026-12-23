# Mind IO browser agent

Supervised Manifest V3 agent for desktop Chrome 120+. This build is independent of the coordinator, dashboard and older inspection pilot. Use it on non-sensitive test pages while evaluating it. It is an unpacked development build.

## Load or update Mind IO 0.8.0

1. In Chrome open `chrome://extensions`. If you already loaded this agent, press **Reload** on its card and reopen the panel. Keep the same folder. New installs use **Developer mode → Load unpacked** and select **apps/chrome-extension/agent/dist**. Check the card shows **0.8.0**. The parent directory contains a separate pilot.
2. Pin Mind IO and click its toolbar icon or use **Alt+Shift+M**. The shortcut can be reassigned at `chrome://extensions/shortcuts`. This opens a [tab-specific Chrome panel](https://developer.chrome.com/docs/extensions/reference/api/sidePanel) only on the tab where you invoked it. Switch back to see that chat again. Opening Mind IO on another tab in the same window starts a separate view. With history on, the first panel opened in a new regular Chrome window restores the most recently selected saved conversation. If a task activates another tab, return to the original tab to review the next action. Dark is the default for new installs. To change an existing theme use **+ → Settings → Theme → Dark → Save**.
3. **Chat** by typing a message and pressing Enter. Shift+Enter inserts a line break. Chat has no tab access and creates no tab group. Chrome may ask once for the selected model server. Ollama uses the installed `qwen3:4b-instruct` tag by default. Click the model name to choose an installed model or **+ → Settings** for other providers. **Test connection** sends a short question and may incur charges.
4. **Use a page** by typing a clear browser command on the tab where you opened Mind IO. Look for the blue **Use** chip and check the site. Press × to send the draft as plain chat instead. If the chip doesn't appear, click the monitor icon to attach the tab manually. A browser command starts a separate task without sending chat history. When a command would send the page to a remote provider, automatic attachment asks you to review and send again. If Chrome withholds the URL, allow Mind IO on this site in Chrome's Extensions menu and stay on the same tab. The panel attaches automatically when access is available. In older Chrome versions use the pinned toolbar action. No website address needs to be typed. Confirm the site chip before sending. Chrome may request persistent site access on first use. Existing grants are reused. Type @ or use **+ → Choose a tab** to choose from sites already visible to the extension.
5. Try **+ → Try local scroll demo** after attaching a test page. This scrolls locally without a model request. To try a search on a page with a single clearly labeled search input, send `search who am i`. A literal search uses a local two-step plan. Review typing and Enter separately. The field and its value are checked again before Enter. More complex requests go through the chosen model. Check actual results on the page.
6. **Approve once** is limited to the displayed operation. Chrome's debugging banner appears during trusted input and approved capture. Closing it can interrupt input. Disable trusted input in Settings to use synthetic DOM events with reduced compatibility. Stop from the panel or on-page control, or press Escape on the controlled page. Already dispatched events cannot be recalled.
7. The selected tab enters a Mind IO group. Start a new task to work on another tab concurrently. Use History to return to running tasks. **Close agent tabs** closes tabs opened by the task that are still in its group.

The **+** menu includes history, suggestions, text attachments and settings. Once a chat starts, the upper-left button slides History in from the side. Click the conversation title for rename, re-run, export and delete. The floating composer stays available during chat generation. Use its square button to stop. Expand **Response details** for the model, token counts and timing. A chat attachment can be one text, HTML, source, JSON or CSV file up to 24,000 characters, subject to the model context limit. Use the × on its tile to remove it before sending. The selected provider receives its contents on that turn. Only the filename is retained as attachment metadata in history. Answers may quote the file. Follow-up turns use bounded recent conversation history. Start a new chat before changing providers. The **Low / Medium / High / Max** slider limits chat replies to 256 / 512 / 1,024 / 2,048 output tokens. Choose **Continue** if a chat response reaches the limit. The slider controls answer length only.

### Fill a form from your own details

1. Open the form, open Mind IO and type `Fill this form.` followed by your details, for example `Full name: Asha Verma, Email: asha@example.com, City: Pune`. You can also attach a text, CSV or JSON file, or save details once in **Settings → My details**.
2. **Review form** lists every field with its value and where that value came from. Edit, untick or complete anything. Fields with no matching detail stay blank under **Needs you**.
3. **Fill** writes the ticked values and reads each one back. The report lists what was filled, what the page changed and what is still blank.
4. The form is submitted only if you ask, as in `Fill this form and submit it.`, and only after a second approval.

The model cannot write values. It only pairs a field with one of your numbered details, and code copies the value. Details found in ordinary sentences are kept only if they appear word for word in your text. Another person's fields, such as an emergency contact, are never offered your own details. Passwords, card fields, files, agreements and custom dropdowns are left to you. Saved details are not encrypted and are never sent to an online model.

### Run a whole job without questions

Press the chip above the message box and choose **Autopilot**. Pressing Run then approves the whole task, within the time limit and sites shown there. Tick **Save and submit without asking** if it may save too. It still asks before anything that spends money, publishes, sends a message, deletes, changes an account or accepts terms. Press Escape on the page to stop it. See [the full list and the reasons](../../../docs/SYSTEM-DESIGN.md#working-without-questions).

| Job | What to do |
| --- | --- |
| Form over several steps | `Fill this form and submit.` with your details. Add `accept the terms` if you accept them |
| One form for each spreadsheet row | Attach a CSV with **+**, then `Fill this form for every row and submit`. Up to 200 rows |
| SEO of a page or site | `Check the SEO of this page` or `Check the SEO of the whole site`. Reads up to 25 pages |
| SEO fields in an editor | `Write the SEO title and description and fill them in`. It never publishes |
| Any repeated job, such as an ad draft | **+ → Automations → Record a new one on this tab**. Do it once, press Stop, then **Save as automation**. Run it again with new values or a CSV |

**On a timer:** open the automation, expand **Run by itself**, choose how often and press **Save schedule**. It runs hourly, daily, Monday to Friday or weekly in a background tab, with the recorded values. Chrome must be open and the computer awake. A run more than an hour late is skipped and noted. If it needs you, it waits and the toolbar icon shows “!”.

A recorded automation uses no model, so it is the reliable choice for long jobs on a 16 GB computer. Budgets and Publish in an ads manager always wait for you.

### Use a free or paid online service

Open **+ → Settings → Provider**, choose a service, press **Get a key**, paste the key and save. Save more than one, and Mind IO moves to the next when a limit is reached. Turn that off under **Online services**. Work on a local model never moves online.

### Ask another AI

Choose **Ask another AI** on a form or in the **+** menu. Send the prompt to a saved service, or copy it into ChatGPT, Claude, Gemini or Grok and paste the answer back. You see the prompt first, and answers come back as drafts to check.

### Click a visible control

Try `click on the blank document for opeing new one` or `Click Blank document` on a template gallery. A blue pointer and outline preview the visible target during review. Check the page, label and destination before choosing **Approve once**. A single named click uses a local selector without a model request. The selector uses interactive elements, accessible names and template titles. It pauses on missing, sensitive or ambiguous controls. If the page changes, check it before resuming. A click confirms that an event was dispatched. The extension checks for a Google Docs editor URL before reporting that the editor opened.

The logo animates during loading. Fast mode or reduced motion keeps the pointer visible without the glide. The pointer belongs to the page overlay and does not move the operating system mouse. It disappears when control ends. For more complex work, the model may still struggle to choose actions. A recognized browser command with no successful action pauses instead of accepting a model's completion claim.

### Ask Gemini and bring the answer back

Open Mind IO on a regular page and try `Ask Gemini: Draft a short paragraph about urban gardens.` You can also say `Open Gemini` to open a fresh tab without submitting a question.

1. In **Ask Gemini**, check the editable prompt. With a request such as `Open Gemini and give form details to Gemini and bring the answer here`, add the question yourself. Use **+ Selected text**, **+ Form labels** or **+ Last answer** when available. Labels come from visible controls with accessible names, titles or placeholders. Field values are not intentionally collected. Check for private text or misleading instructions in labels. Selection can be empty in canvas editors. Paste any missing details.
2. **Open & send** authorizes a single submission of this draft to the [Gemini website](https://support.google.com/gemini/answer/13275745?hl=en) using your browser session. This goes to Google even if the model picker shows Ollama. No Gemini API key or local model planning call is needed. Chrome may ask for site access. Sign in yourself if required. A pre-existing draft, an unfamiliar layout or a changed prompt stops the flow.
3. The agent waits for a new answer associated with this question. It returns to the original unchanged tab if you stayed on the Gemini tab. Otherwise open the original panel yourself. The response is displayed in Mind IO. Expand **Sent to Gemini** to review the actual question. With history enabled, the approved prompt and reply are kept on this device. Check the Gemini tab if the answer looks incomplete. Model streaming, site redesigns and the browser's visibility rules can affect detection. The agent never automatically resends a submitted prompt.
4. From Google Docs, choose **Insert into Docs**, then send the proposed command. Or type `Write the para here in doc google` or `Insert in this document: A sample sentence.` The separate **Insert into Google Docs** review is editable. Click inside the document to put the caret where you want the text, then choose **Insert once**. Trusted input is required. The extension checks the editor URL, original document, focused editor frame and visible selection before dispatching text. It cannot verify a cloud save. Check the document before repeating. If the editor is unavailable, use the copy button and paste manually.

### Keep a conversation after restarting Chrome

Keep **Settings → Local data → Save and restore conversations** enabled and use the same Chrome profile and unpacked extension folder. Reopen Mind IO from the toolbar after restarting Chrome. The panel restores the last saved conversation, including linked browser runs. The history drawer also lists earlier conversations. **New task** deliberately starts blank. Other tabs stay independent until you open a saved chat there. Settings and saved messages live on this device. Moving folders, removing the extension or clearing its data can lose them.

Plain chat saves the question before waiting for the provider and checkpoints partial responses about every two seconds. If Chrome closes, an unfinished reply is marked interrupted. Mind IO never resubmits the message automatically. Only a bounded portion of a chat is sent as follow-up context. Displayed browser activity and Gemini answers do not become automatic model context. Browser permissions are managed separately by Chrome. Active tab ownership, draft approvals and in-progress browser tasks are session-only. A restarted browser will not execute an old approval.

### Reply language

New and upgraded installations default to English. Choose **Settings → Reply language** to switch languages or use Auto. An explicit translation request can override that preference. Short English greetings get a brief prompt without earlier replies so that a previous language mistake is less likely to repeat. Model output can still vary.

## Build from source

Use Node 22.21+ from the repository root. The included dist folder can be loaded without building.

```powershell
cd apps/chrome-extension/agent
npm.cmd ci
npm.cmd run build
```

To exercise a controlled page manually from this directory run `npm.cmd run demo` and open `http://127.0.0.1:4173/`. With a model connected try “Use the sample attendee details to fill the draft. Preview it and report what you see.” Stop the fixture server with Ctrl+C. The older pilot’s form contains a password field and deliberately triggers a handoff. Click Reload on the extension card after rebuilding.

## Models and privacy

| Provider | Cost | API base |
| --- | --- | --- |
| Ollama | Local | http://127.0.0.1:11434 |
| LM Studio | Local | http://127.0.0.1:1234/v1 |
| llama.cpp | Local | http://127.0.0.1:8080/v1 |
| Groq | Free plan | https://api.groq.com/openai/v1 |
| OpenRouter | Free models, with `:free` in the name | https://openrouter.ai/api/v1 |
| Gemini | Free plan. Google may use free requests to improve its products | https://generativelanguage.googleapis.com/v1beta/openai |
| NVIDIA NIM, Cohere, Cerebras, Hugging Face | Trial or small free allowance | Filled in for you |
| Mistral, Grok (xAI), DeepSeek, OpenAI, Anthropic | Paid | Filled in for you |
| Custom | Any | Enter the full compatible base including version path. HTTPS or loopback HTTP only. |

Free limits change often. Check them in your account. Groq and Grok are different companies.

- Start an already-installed local server, bound to loopback. For Ollama use `ollama list` to check the exact tag. The default is `qwen3:4b-instruct`. Ollama alone is enough. No model is downloaded. **Detect local models** probes the three loopback model lists concurrently after a user gesture. Select a returned ID or type it manually. **List models** uses the selected endpoint's `/models` route. Some compatible services support inference without this route.
- The shared transport uses streaming OpenAI-compatible Chat Completions, including [Ollama](https://docs.ollama.com/api/openai-compatibility), [Anthropic compatibility](https://platform.claude.com/docs/en/api/openai-sdk), [Gemini compatibility](https://ai.google.dev/gemini-api/docs/openai) and [OpenRouter](https://openrouter.ai/docs/api/reference/overview). Set **Native tool calls** and **Vision** according to the actual model. If tools fail with an unsupported request the adapter can retry in strict JSON mode. Use a fallback model only if you approve it on the same endpoint. OpenRouter and third-party proxies may route requests upstream under their own terms.
- For paid APIs enter the higher input and output prices of the selected models in dollars per million tokens. Estimates use reported tokens where available and approximate missing usage. Preflight and post-response checks cannot guarantee a provider invoice ceiling. Use account-level spending controls too.
- Keys are bound to provider and base URL. Chrome local storage is unencrypted unless you choose a passphrase. A passphrase enables PBKDF2 and AES-GCM with a random salt and IV. The unlocked key stays in trusted extension session storage until the browser exits or you forget the key. Enter the passphrase with an empty key to unlock. Switching endpoints never migrates a key. Do not embed credentials in a base URL.
- For browser tasks the chosen provider receives your task, bounded page excerpts, visible labels, reduced link paths, recent steps and excerpts from other task tabs. A screenshot requires a separate approval and vision support. Text, URLs and screenshots may contain personal data. Never attach a sensitive account. Local-only inference requires choosing a trusted loopback server that does not forward data. Voice input requires on-device browser support, with no cloud fallback.
- Chrome host permissions are optional and requested per scheme and host, covering all ports on that host. Review or revoke grants from Settings. The debugger permission is powerful and install-time. Execution is limited in code to task-owned tabs. No externally connectable endpoint, persistent page script, remote code loader or model-supplied JavaScript.
- Saved history contains prompts, partial chat replies, answers, any submitted Gemini questions, origins and step labels on this device. Turn off history to keep future runs in the browser session only. The most recent approved screenshot per run is session-only. Clear finished tasks from Settings. Markdown exports contain conversation content. Redacted diagnostic exports contain counters, action types, durations and status only.

## Test

See [verification results and screenshots](VERIFICATION.md) for the tested environment and remaining gaps.

```powershell
npm.cmd test
npx.cmd playwright install chromium --no-shell
npm.cmd run e2e
# Optional, with Ollama running locally and qwen3:4b-instruct already installed
npm.cmd run test:ollama
# Optional, fills the synthetic form with a real installed model
$env:MIND_MODEL = "qwen3:4b-instruct"; node tests/form.mjs
```

The browser harness creates a temporary profile and a copy of the built extension. The release smoke test first loads the unmodified bundle and checks initial host grants, panel behavior and provider selection. A separate throwaway copy uses an extension button to trigger the packaged toolbar listener and check native Chrome panel scopes. The interaction harness pre-grants loopback access in the test copy and selects a mock server on a random port through the Custom provider UI. It runs the packaged side-panel document in an extension tab. This exercises real worker messages, DOM injection, Chrome tab groups and trusted input without a user's profile or a live provider. The temporary profile is removed when the suite finishes. See [Playwright extension testing](https://playwright.dev/docs/chrome-extensions). The root `npm.cmd test` checks the original pilot, dashboard, daemon, router and transport separately.

## Architecture

See [system design](../../../docs/SYSTEM-DESIGN.md) for job types, the risk gate, memory and edge cases. The chart below shows the general step-by-step agent.

```mermaid
flowchart TD
  U[User in React side panel] -->|Send message or attach and start| W[MV3 service worker]
  W -->|Chat without a tab| Q[Recent messages and optional text file]
  Q --> R[Stream reply from selected model without tools]
  W --> T[Task group and origin checks]
  T --> O[Isolated observation and cursor]
  O --> C[Bounded context and page changes]
  C --> P[Selected local or external model]
  O -->|Named click or literal search| L[Local action plan]
  O -->|Gemini or Docs request| E[Editable text review]
  E --> G
  L --> G
  P --> V[Strict single-action schema]
  V --> G{Policy and review}
  G -->|Needs consent| U
  U -->|One-time approval| G
  G -->|Allowed| D[Recheck document and target]
  D --> A[Tab API, CDP or DOM event]
  A --> O
  G -->|Blocked or done| H[Pause, handoff or finish]
  W --> S[Session checkpoints and local history]
```

The worker owns the task state machine. Target identity combines tab membership, group, origin, document observation stamp, stable isolated-world element ID, label, control type, link and hit testing. Mutations are sequential within a task. Independent tasks and local discovery run concurrently. A fresh observation follows each dispatched action. The model evaluates the resulting page, while repeated proposals, stale controls and limits can interrupt the loop. A dispatched action is not proof a site accepted it.

A worker restart pauses interrupted browser tasks. A chat interrupted mid-stream can be retried. Resume discards the previous proposal and observes again. Never assume a pending write failed. Check the site before continuing. Browser exit clears session checkpoints. This extension does not open a remote-control bridge.

## File tree

```text
agent/
  README.md
  VERIFICATION.md
  package.json
  package-lock.json
  tsconfig.json
  vite.config.ts
  sidepanel.html
  public/
    manifest.json
    icon16.png, icon32.png, icon48.png, icon128.png
  src/
    background/
      worker.ts       per-tab panel activation, trusted messages and lifecycle
      language.ts     reply preferences and short greeting handling
      form.ts         form steps, submit and result checks
      recipe.ts       record, replay and CSV rows
      seo.ts          site check and SEO fields
      plan.ts         scheduled automations
      memory.ts       storage limits and learned form matches
      run.ts          observe, plan, approve, dispatch and verify
      control.ts      CDP, DOM fallback, capture and observation
      tabs.ts         group ownership, navigation and cleanup
      transfer.ts     reviewed Gemini round trip and Docs dispatch
    content/seo.ts    page facts, robots, sitemap and link checks
    content/page.ts   isolated DOM scanner, stable IDs and cursor
    content/transfer.ts   isolated editor and new reply checks
    providers/
      chat.ts         SSE transport, tools, vision and errors
      failover.ts     saved services, limits and switching
      ollama.ts       native local transport and memory check
      models.ts       discovery, bounded retries and fallback
      registry.ts     provider endpoints and key scope
      vault.ts        local credentials and passphrase mode
    shared/
      types.ts        configuration and task records
      messages.ts     runtime validation for panel messages
    sidepanel/
      main.tsx        chat, history, attachments and diagnostics
      conversations.ts   tab view recovery and linked transcripts
      Brand.tsx       animated Mind IO mark
      Layer.tsx       accessible dialog and popover shell
      ModelPicker.tsx model list and reply length control
      grants.ts       optional permission tracking and reuse
      SiteAccess.tsx  site access request and cancellation
      attachment.ts   host scoping and tab identity checks
      Autopilot.tsx, Automations.tsx, AskAI.tsx, FormReview.tsx
      Services.tsx, Memory.tsx
      Settings.tsx    providers, controls and permissions
      style.css       Tailwind and responsive themes
    tools/
      autopilot.ts    what may run unasked
      form.ts         matching, fitting and CSV rows
      seo.ts          SEO rules and draft checks
      recipe.ts       recorded steps
      ask.ts          prompt and answers for another AI
      actions.ts      schema, site restrictions and review policy
      context.ts      bounded snapshot cache and diffs
      search.ts       literal search planning and revalidation
      intent.ts       composer command detection and label parsing
      click.ts        single-control matching and result checks
      transfer.ts     explicit transfer requests and draft parsing
  tests/
    autopilot.mjs     Autopilot, CSV, SEO and automations in Chromium
    schedule.mjs      scheduled runs in a hidden tab
    services.mjs      switching between online services
    demo.html
    demo.mjs
    ollama-local.mjs
    intent.test.ts
    language.test.ts
    tab-panel.mjs
    search.test.ts
    release.mjs
    browser.mjs
    transfer.mjs
    transfer.test.ts
    messages.test.ts
    attachment.test.ts
    chat.test.ts
    context.test.ts
    providers.test.ts
    tools.test.ts
  preview.png, effort.png, attachment.png, settings.png, chat.png
  menu.png, history.png, details.png
  cursor.png, command.png, loading.png, click-review.png
  gemini-review.png, gemini-reply.png, docs-review.png
  narrow.png
  review.png
  dist/               generated unpacked extension
    manifest.json
    sidepanel.html
    icon16.png, icon32.png, icon48.png, icon128.png
    worker.js
    panel.js
    assets/           hashed CSS and shared JS
```

## Troubleshooting and release gaps

- **Cannot attach** — open a regular website, click the monitor and approve the site in Chrome if asked. If you see a hostname entry field, reload the agent and verify the version. Chrome internal pages, extension pages and the Web Store are unavailable. A change of origin requires a new review. A tab moved out of its group loses task access.
- **Ollama access denied** — open **+ → Settings → Ollama access**. If the server returns HTTP 403, include only this installation's exact extension origin in the local [Ollama origin setting](https://docs.ollama.com/faq) (`OLLAMA_ORIGINS`) and restart Ollama. Keep existing allowed origins if needed. Moving an unpacked extension to another folder can change its ID. Avoid wildcards and keep Ollama bound to loopback.
- **No local models** — check that the server is listening on the expected loopback port. For a different port use Custom. Check extension host grants and the server origin policy.
- **Interrupted after about 90 seconds with zero steps** — earlier versions used a 90-second planning deadline. A cold or slow local model could reach that deadline before producing an action. Local planning now has up to four minutes per request. A timeout pauses that step and explains what to do. The Max setting controls chat answer length. Explicit Gemini and Docs commands skip the planner.
- **Provider errors** — verify model ID, API base, key, account access, optional permissions and support for streaming. Some services reject optional streaming fields or browser requests. Turn off tools for prompt-only models. A timeout, invalid JSON or incomplete stream never authorizes a partial tool call.
- **Page won't respond** — close DevTools on the target if it conflicts with the debugger. DOM events are synthetic. Complex drag targets, native menus, embedded third-party frames and browser dialogs may require manual action. A password or verification challenge pauses the task. Enter secrets yourself. Browser upload files must be chosen explicitly in the panel and are limited to 5 MiB.
- **Current scope** — same-origin frames and open shadow roots only. Conventional new-window links are routed to task tabs. Arbitrary script-created popups are not adopted. Cookie banners use ordinary reviewed controls. Closed roots, cross-origin frame contents, arbitrary canvas coordinates and full browser accessibility trees need further work. DOM and resource quiescence are bounded heuristics. The visual indicator can be obscured by a hostile page or top-layer dialog. Keep the panel Stop control accessible.
- **Security review** — default bank and password-manager matching and injection detection are heuristic. Prefer a narrow site allowlist. Manually review every proposed side effect. Site content can be deceptive. Before release, audit permissions, provider data handling, dependency licenses, storage quotas and the [Chrome Web Store policies](https://developer.chrome.com/docs/webstore/program-policies/policies). Publish an accurate privacy policy and disclosures. No store approval or WCAG certification is claimed.
- **Next validation** — test the pinned action and permission prompts in the installed desktop Chrome profile, actual model formats and spend reporting, sustained sessions, accessibility with screen readers, network loss, hostile sites and a broader browser matrix. Benchmark model quality on target hardware before drawing performance conclusions.