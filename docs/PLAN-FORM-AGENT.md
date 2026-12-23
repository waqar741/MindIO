# Plan: a local browser agent for 16 GB laptops

Written 23 December 2026. Agent 0.7.0 builds phases 1 to 5. See [SYSTEM-DESIGN.md](SYSTEM-DESIGN.md) for how it works now.

| Phase | Status |
| --- | --- |
| 1. Capture | Built and tested |
| 2. Answer sheet and filling | Built and tested, now with several steps, scripted dropdowns and CSV rows |
| 3. Local speed | Built, with a low-memory warning |
| 4. Ask another AI | Built. API route and copy-and-paste route |
| 5. Automation, including Meta Ads | Built and tested on a synthetic ads page. Not tried on Meta itself |
| 6. Proof on real hardware | Started in the cloud, not yet on your laptop |

## Measured results

Real models on 4 virtual CPUs with 16 GB RAM and no graphics card. A laptop will differ.

**Matching 50 fields across three synthetic forms, three runs each:**

| Model | Correct | Typical time per form | Memory |
| --- | --- | --- | --- |
| **`qwen3:4b-instruct` (default)** | 100% | 14 s | 4.3 GB |
| `qwen3.5:4b-q4_K_M` | 100% | 19 s | 3.9 GB |
| `qwen3.5:2b-q4_K_M` | 96% | 9 s | 2.2 GB |
| `qwen3.5:9b-q4_K_M` | 98% | 33 s | 6.5 GB |

These times send every field to the model. The extension matches ordinary labels in code first, so real use is quicker. The forms are few and simple, so 100% means no mistakes here, not on every site.

**Old and new code with the same model (different test pages, so compare the outcome, not the seconds):**

| Code | Page | Result |
| --- | --- | --- |
| 0.5.0 | 15 fields, 40-link menu | 54 s, 0 of 10 values filled, model claimed success |
| 0.5.0 | 15 fields, 120-link menu | Error, page too long for the 4,096 context |
| 0.6.0 | 13 questions, 200-link menu | 4.3 s warm, 8.7 to 10.8 s cold, known values correct, none invented |

**What the 4B model can't do:** plan several steps alone. On a synthetic ads page it created a campaign but saved it empty, on every run of the final version. Phase 5 is designed around that.

## Goal

A Chrome side panel that works like Claude in Chrome but runs a local model on a 16 GB RAM laptop. It captures the page properly, takes a prompt, fills the form, and never makes up a value. There are two ways to get an answer:

1. **Local:** the model on the laptop does the work. Nothing leaves the machine.
2. **Ask another AI:** a prompt goes to Claude, ChatGPT or Gemini, the answer comes back, and it is placed in the form after review.

## What was wrong in 0.5.0

Measured on 23 December 2026 with its scanner and prompt builder on a synthetic 20-field job form. Token counts are estimated at 3.5 characters per token.

| Page | Prompt size per step | Form fields the model can see | Submit button visible |
| --- | --- | --- | --- |
| Form only | ~840 tokens | 20 of 20 | Yes |
| Form + 40 menu links | ~2,330 tokens | 20 of 20 | Yes |
| Form + 120 menu links | ~4,040 tokens | **0 of 20** | **No** |
| Form + 200 menu links | ~3,670 tokens | **0 of 20** | **No** |

| Problem | Where | Effect |
| --- | --- | --- |
| The scan stops at 140 controls in page order, then the prompt builder cuts from the end | `content/page.ts`, `tools/context.ts` | Menus use up the space and the form is lost |
| Current values and ticked boxes are not captured | `content/page.ts` | The model can't tell what is already filled, or check its own work |
| `type` accepts any text the model writes | `tools/actions.ts` | Nothing stops an invented value |
| One model call and one approval per field, 16 steps at most | `background/run.ts` | A 20-field form can't finish at the default limit |
| The context size is never sent to Ollama | `providers/chat.ts` | Settings say 8,192, but Ollama's documented default is 4,096, so long prompts can be cut silently |
| "PIN code" and "Company secretary" are treated as secrets | `content/page.ts` | Ordinary address and company fields are refused |
| Any password box stops the whole page | `content/page.ts` | Sign-up forms are unusable, even their ordinary fields |
| The default model is `phi3:latest` | `shared/types.ts` | An older model with no tool or vision support configured |

## The main idea

**The model never writes a value into a form. It only chooses which of your facts belongs in which field.**

```text
Your prompt / file / saved profile / AI answer
        |
        v
  Answer sheet: numbered facts, each with its source
        |
Page -> Field list -> 1. Exact matching in code (no model)
                      2. Model matches the leftovers: field 7 = fact 3
                      3. No match: left blank, and you are asked
        |
        v
  One review table -> Fill -> Read back and check -> Report
```

The JSON schema given to the model only allows existing field numbers and fact numbers, or "none". Code copies the value, so an invented phone number is impossible rather than discouraged. The model can still pick the wrong fact, which is why the review table shows the source beside every value.

When facts come from free text, the model proposes them and code keeps only those found word for word in that text. Date, phone and name changes (such as splitting a full name) are done in code.

Open questions such as "Why do you want to join?" have no fact to copy. They are marked **needs an answer**. You type one, ask the local model for a draft, or use Ask another AI. Drafts are labelled as drafts.

## Speed on 16 GB

Without a graphics card, both reading the page and writing the answer are slow, so the biggest gain is fewer and shorter model calls.

| | 0.5.0 | 0.6.0 |
| --- | --- | --- |
| Model calls for 20 fields | 20 or more | 0 to 2 |
| Text read (page with 40 links) | ~46,500 tokens (20 x 2,330) | ~1,500 tokens (target) |
| Approvals | 20 | 1 to fill, 1 to submit |

Other changes:

- Use Ollama's own `/api/chat`, which accepts the context size, a JSON schema and a keep-loaded time. Its `/v1` route does not take a per-request context size.
- Load the model when the panel opens and keep it loaded for 30 minutes. The Ollama default is 5.
- Turn off thinking for matching.
- Keep the fixed instructions first in every prompt so Ollama can reuse them.
- Show load, reading and writing time separately in Response details.

### Model choice

| Use | Model | Download | Note |
| --- | --- | --- | --- |
| **Default** | `qwen3:4b-instruct` | 2.5 GB, or none if installed | Best result here, and faster than the newer 4B |
| Reads images | `qwen3.5:4b-q4_K_M` | 3.3 GB | Only needed for screenshots |
| Not worth it here | `qwen3.5:9b-q4_K_M` | 6.6 GB | More than twice as slow and no more accurate |
| No Ollama | Chrome's built-in Gemini Nano | Chrome manages it | Needs 16 GB RAM, 4 cores and 22 GB free disk on CPU. Later option |

Published CPU speeds for the 9B model (about 6 to 12 tokens per second) are estimates from blogs. The measured results above replace those estimates, and phase 6 repeats them on your laptop.

## Ask another AI

The providers' terms limit how this can be built:

- **Claude:** the consumer terms (section 3, effective 8 October 2025) bar access "through automated or non-human means, whether through a bot, script, or otherwise", except with an API key or explicit permission.
- **ChatGPT:** the terms of use prohibit automatically or programmatically extracting data or Output. Confirmed through search, the page itself could not be opened from here.
- **Gemini:** Google's terms bar automated access that goes against its machine-readable instructions such as robots.txt. Whether a user-directed extension counts is not settled.

An extension that types into claude.ai or chatgpt.com and reads the reply risks the user's account, and it breaks whenever those sites change. So there are two supported routes:

| Route | How it works | Cost |
| --- | --- | --- |
| **Automatic, by API key** | One click sends the reviewed prompt. The answer lands in the answer sheet. The connections already exist | Pay per use |
| **Assisted, by website** | Mind IO writes the prompt, copies it and opens the site. You paste, send and copy the reply. **Use copied answer** brings it back | Your existing plan |

In both routes the prompt lists only the questions and the facts you ticked. The answer is untrusted text: it can fill fields after review, but can never trigger an action. The existing Gemini website automation stays as it is until you decide, and is not extended to Claude or ChatGPT.

## Phases

Each phase ends with something usable and its tests passing.

### 1. Capture
- Scan form fields first, then controls related to the task, then the rest. Report how many were left out.
- Record group title, section, required, type, current value, ticked state, options, limits and error message. Never record values of sensitive fields.
- Find labels from nearby text when a field has none.
- Fix the PIN code and secretary mistakes. Block only the password field, not the page. Login and CAPTCHA pages still stop.
- **Done when:** all four pages in the table above show 20 of 20 fields and the submit button.

### 2. Answer sheet and filling
- Facts from the prompt, a text, CSV or JSON file, and a profile saved on this device.
- Exact matching, then model matching by number only.
- One review table with field, value, source, edit and tick. One approval fills them all.
- Read every field back. Report filled, changed by the site, and left blank.
- Submit is a separate approval, unless you turn on Autopilot with saving allowed.
- **Done when:** the 20-field form fills with one approval, and no value lacks a source.

### 3. Local speed
- Ollama adapter, warm-up, schema output, timings, and a warning when free memory is low for the chosen model.
- **Done when:** the context size is confirmed by Ollama and matching uses at most two calls.

### 4. Ask another AI
- API and assisted routes sharing one review screen, with answers split back to the right questions.
- **Done when:** three open questions go out as one prompt and return to the correct three fields.

### 5. Automation, including Meta Ads
A small local model is dependable at matching and unreliable at planning. So the plan is made once and then replayed by code.

- **Recipes:** a saved list of steps such as open, click, fill, wait and check. Create one by recording yourself once, or have a stronger AI draft it for you to review.
- Each fill step uses the same answer sheet, so one recipe can run for every row of a CSV file.
- Every step checks that the expected screen appeared, and stops if it did not. The local model only helps find a button that moved or was renamed.
- **Meta Ads:** create drafts, fill campaign, audience and creative fields, and read results into a report. Publishing, budgets, billing and deletion always need their own approval, every time. Check Meta's automation terms first, and prefer its official Marketing API for bulk work.
- Custom dropdowns are needed here first, because ad tools use them everywhere.
- **Done when:** a recorded recipe creates three correct drafts from three CSV rows on a synthetic ads page, and never publishes.

### 6. Proof on real hardware
- Twelve synthetic forms: job, address, dropdowns, radios, dates, multi-step, frames, custom widgets, poor labels, heavy menus, missing data, and hidden hostile instructions.
- Run each candidate model three times on a 16 GB machine.

| Measure | Pass mark |
| --- | --- |
| Values with no source | **0, always** |
| Submitted without approval | **0, always** |
| Correct value in the correct field | 95% or more |
| Missing data left blank | 100% |
| 20-field form, model loaded | Under 30 seconds (target, unmeasured) |

### Later
PDF and Word sources, screenshots for canvas pages, and Chrome Web Store release work.

## Not changing
The approval step, site blocking, stop button and local-only default stay. The dashboard, daemon and multi-laptop work wait until this extension is good on one laptop.

## Sources
- [Ollama FAQ](https://docs.ollama.com/faq) and [structured outputs](https://docs.ollama.com/capabilities/structured-outputs)
- [Report on the `/v1` route and context size](https://github.com/openclaw/openclaw/issues/4028) (user report, not official)
- [Qwen3.5 tags](https://ollama.com/library/qwen3.5/tags)
- [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) and [its structured output](https://developer.chrome.com/docs/ai/structured-output-for-prompt-api)
- [Prune4Web](https://arxiv.org/pdf/2511.21398) and [FocusAgent](https://arxiv.org/pdf/2510.03204): research on trimming pages for smaller models
- [How Claude for Chrome's page tools work](https://gist.github.com/sshh12/e352c053627ccbe1636781f73d6d715b) (unofficial)
- [Anthropic consumer terms](https://www.anthropic.com/legal/consumer-terms), [OpenAI terms](https://openai.com/policies/row-terms-of-use/), [Google terms](https://policies.google.com/terms)

Except for the Anthropic terms, these were read through search results because this environment blocks the sites.
