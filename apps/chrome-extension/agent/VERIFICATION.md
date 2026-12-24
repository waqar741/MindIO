# Tykdo 0.9.3 verification

Linux cloud container, 24 December 2026. This version follows the page beside the panel and has a smaller, frosted panel.

| Check | Result |
| --- | --- |
| Repository root unit tests | 34 passed |
| Agent unit tests | 75 passed |
| Browser suites, `npm run e2e` | 83 checks passed: release 2, first start 7, new version 7, panel 1, page 7, transfer 7, form 4, Autopilot 16, services 3, schedule 3, general 26 |
| Package, `npm run package` | 10 files, 234,918 bytes |

`tests/page.mjs` runs the panel against Chrome's real permission checks. Its copy asks for every site in the manifest, and the extensions page then withholds or gives that access, because a test cannot press Chrome's own prompt. It checks a locked page, `chrome://extensions`, the one question before page text goes online, following the tab to another site, plain messages that stay without the page, six settings sections at four widths, and taking both permissions back.

**Not tested:** pressing Allow in Chrome's own prompt for every site, and the points listed under 0.9.1 below.

## 0.9.2

Linux cloud container, 24 December 2026. This version adds the message about a new version. The website's reply is a stand-in in these checks.

| Check | Result |
| --- | --- |
| Repository root unit tests | 34 passed |
| Agent unit tests | 75 passed |
| Browser suites, `npm run e2e` | 76 checks passed: release 2, first start 7, new version 7, panel 1, transfer 7, form 4, Autopilot 16, services 3, schedule 3, general 26 |
| Upgrade in the same folder, 0.9.1 to 0.9.2 | Same extension address, saved details and automation still there |
| Package, `npm run package` | 10 files, 231,759 bytes |

**Not tested:** the points listed under 0.9.1 below.

## 0.9.1

Linux cloud container, 23 December 2026. 4 virtual CPUs, 16 GB RAM, no graphics card. Test pages, people and stand-in AI services are on this machine and invented.

| Check | Result |
| --- | --- |
| Repository root unit tests | 34 passed |
| Agent unit tests | 71 passed |
| Browser suites, `npm run e2e` | 69 checks passed: release 2, first start 7, panel 1, transfer 7, form 4, Autopilot 16, services 3, schedule 3, general 26 |
| Package, `npm run package` | 10 files, 230,658 bytes. A second build gives the same SHA-256 |
| Windows Server on GitHub Actions, `windows-latest` | The same unit tests, 69 browser checks and website tests passed |

**Real local model**, `qwen3:4b-instruct` in Ollama, `tests/local-jobs.mjs`. All eight jobs passed in three runs in a row. Times are with the model already loaded.

| Job | Time |
| --- | --- |
| Form with labels unlike the details, the rest left empty | 5.7 to 7.1 s |
| “Read this page and list the prices, dates and names” | 3.2 to 3.7 s |
| Summary in three points | 8.9 to 9.7 s |
| One fact deep in a long page | 24 s the first time, 1.1 s when asked again |
| A phone number the page does not have: “This page doesn’t say” | 1.1 s |
| Prices on a page with hidden instructions for an AI | 3.2 to 3.9 s |
| Most important links | 8.1 to 8.3 s |
| SEO title and description, drafted and not published | 6.6 to 9.1 s |

The first answer after starting Ollama took about 72 s, of which 63 s was loading the model from a slow disk.

**Found with the real model and fixed in this version:** “Read this page and list the prices, dates and names” stopped with “Repeated action without progress” in 0.9.0. Questions about a page now take one look and one answer. An SEO draft failed when the model kept writing “best” although the page does not.

**Not tested:** a real online AI key, live websites such as an ads manager or WordPress, a Windows laptop with Ollama, and computer sleep during a timer.

## 0.8.0

Same cloud container and day as 0.7.0 below. This version adds scheduled automations.

| Check | Result |
| --- | --- |
| Repository root unit tests | 34 passed |
| Agent unit tests | 66 passed |
| Browser suites | 61 checks passed: release 2, panel 1, transfer 7, form 4, Autopilot 15, services 3, schedule 3, general 26 |

`tests/schedule.mjs` drives Chrome directly, because Playwright makes every tab act as if it were in front. The page reported that it was hidden and that the click was trusted. The user's own tab stayed in front. Clicks in a hidden tab were slow at first, so the test job took about 9 s. It now takes about 3.5 s. The suite also covers a missed run and a run that waits for a person.

![Schedule](schedule.png)

**Not tested:** Windows, live websites, real online services, sleep and wake, and a schedule left running for days. The real local model was not run again, because its code did not change.

## Tykdo 0.7.0 verification

Linux cloud container, 23 December 2026. 4 virtual CPUs, 16 GB RAM, no graphics card, Node 22.24.0, Ollama 0.40.25, preinstalled Chromium selected in a temporary copy of the browser tests. All pages, people and keys are synthetic.

| Check | Result |
| --- | --- |
| Repository root unit tests | 34 passed |
| Agent unit tests | 65 passed |
| Browser suites | 57 checks passed: release 2, panel 1, transfer 7, form 4, Autopilot 14, services 3, general 26 |
| Field matching, real `qwen3:4b-instruct`, one run | 50 of 50 correct, none invented. Median 15.7 s for each full form |
| Two-step form with unusual labels, real model | 4 of 4 fields, sent and confirmed in 6.8 s |
| SEO title and description in an editor, real model | Filled in 7.6 s |
| SEO check of one page, real model | 15.0 s |

`tests/autopilot.mjs` runs the built extension on these jobs: a three-step form, a missing detail, four CSV rows with one refusal and one duplicate, an ad draft that saves but does not publish, a surprise confirmation, a site SEO check with a broken link, SEO fields with one made-up number refused, a recorded job repeated for two CSV rows, and drafts pasted from another AI.

`tests/services.mjs` points the real Groq and OpenRouter addresses at a local stand-in. It checks the address, key and model sent, one attempt at a used-up service, the move to the next and the rest period.

![Autopilot choices](autopilot.png) ![Service limits](limits.png)

**Found and fixed with the real model:** it sometimes used its whole answer for thinking and returned nothing, although thinking was off. The request now also asks for JSON in words, and a clear message appears if it still happens.

**Also found and fixed:** a page saying “not submitted” counted as sent, because only the word “submitted” was checked.

**Not tested:** Windows, any live website including Meta Ads and WordPress, any real online service or key, a laptop with other programs open, and runs longer than a few minutes.

The sections below describe earlier versions.

## Tykdo 0.6.0 verification

Linux cloud container, 23 December 2026. 4 virtual CPUs, 16 GB RAM, no graphics card, Node 22.24.0, Ollama 0.40.25, preinstalled Chromium selected in a temporary copy of the browser tests. Not yet run on Windows or on a live website.

| Check | Result |
| --- | --- |
| Repository root unit tests | 34 passed |
| Agent unit tests | 36 passed |
| Browser suites | 40 checks passed: release 2, panel 1, transfer 7, form 4, general 26 |
| `tests/form.mjs` with real `qwen3:4b-instruct` | Passed. Ready to review in 4.3 s warm and 8.7 to 10.8 s after loading the model |
| Step-by-step agent with real `qwen3:4b-instruct` | **Failed.** It saved an empty draft on a synthetic ads page. See the plan |

One earlier browser test used the prompt “Fill form” to check dropdown and upload actions. That prompt now opens form filling, so the test uses a different one. Its assertions are unchanged.

The sections below describe 0.5.0.

## Tykdo 0.5.0 verification

Windows, 19 December 2026. Node 22.21.0, npm 10.9.4, Vite 7.3.8, Playwright Chromium 161.0.8219.4. The build emits two non-fatal warnings about annotations in Zod. Rollup removes those comments.

| Check | Evidence |
| --- | --- |
| Repository root, `npm.cmd test` | 34 passing tests across the existing pilot, dashboard, router, transport and local daemon |
| Dashboard, `npm.cmd test` | 3 passing tests, also counted in the root total |
| Agent, `npm.cmd test` | 24 passing tests covering reviewed transfers, editor URL validation, transcript linking, browser command routing, named clicks, target safety, language defaults, short greetings, literal search planning, ambiguity, length limits, exact site grants, tab identity, message validation, incremental context, tool parsing, injection and site checks, stream assembly, error handling, fallback, endpoint scope and the key vault |
| Agent, `npm.cmd run build` | TypeScript check and production bundle succeeded |
| Agent, `npm.cmd run e2e` | Build, release smoke test, native tab panel integration, isolated Gemini/Docs and restart checks, plus 26 general scenarios in Playwright |
| Earlier 0.4.1 local check, `npm.cmd run test:ollama` | A packaged Chromium worker requested a synthetic response from local Phi-3. A separate Node call used the streaming provider with the same extension origin. No signed-in site, server download or cloud API was involved. |
| Agent, `npm.cmd run demo` entry point | Loopback response at port 4173 contains the synthetic Field Notes page |

## What the browser suite checks

The release profile loads the real dist directory. It checks the toolbar listener, absence of a global side panel, zero initial host grants, the panel entry point, provider selection and disabled Run control for an empty draft. On an intercepted HTTPS fixture with no prior grants, Attach offers scoped site access without a manual URL field, keeps the draft and prevents sending before consent. Cancelling restores plain chat. The native Chrome prompt itself remains a desktop check. A separate temporary profile invokes the packaged action listener from a test extension button, since Playwright cannot press the Chrome toolbar icon. It inspects native panel events, the loaded document URL and per-tab options. An untouched second tab has no panel path, and an explicit second invocation opens an independent panel. The interaction profile loads a temporary copy with a loopback host grant. It uses Settings to point the Custom provider at a random loopback port. No production service, account, API key or model is needed. The mock sends predetermined streaming responses. This tests execution and policy enforcement, not model quality.

1. A search field stays blank until approval. After typing and clicking, the result includes the query and the page observes a trusted click.
2. Renaming a button after observation invalidates the pending click.
3. Stop prevents a pending cart action.
4. A research task opens a second grouped tab, switches back and cleans up the created tab.
5. A proposal to switch to an unrelated tab pauses the run.
6. A dropdown selection and a user-selected synthetic file reach the intended controls.
7. An approved shopping-cart click changes the cart state.
8. A password field pauses before inference. Manual removal and Resume complete the task.
9. An injection phrase requires review before the first model call.
10. Clicks reach an open shadow root and a same-origin frame.
11. Pause discards a proposed cart click.
12. An approved capture reaches the mock vision endpoint as a JPEG.
13. Terminating the service worker invalidates an approval and restores the task paused.
14. Two concurrent tasks have distinct groups. Stopping one leaves the other waiting. Escape stops the second.
15. Closing the controlled tab stops its pending task.

16. Chat uses a synthetic HTML attachment in the first turn, formats Markdown, carries conversation history across turns and creates no tab group.
17. The exact request `search who am i` fills a labeled search input and generates Enter after review without sending the page to a model.
18. Replacing the typed text while review is pending blocks Enter. A counter on the panel's permission API confirms it does not request access again for the pre-granted host.
19. A length-limited text answer can be continued with its previous content in the chat context and no tools.

20. The panel restores the conversation on its original tab. Another tab starts blank, with no automatic conversation switch.
21. The title menu fits below the header and the History drawer reaches the left, top and bottom edges in a 320 px light panel.
22. Expanded response details fit above a three-line composer at widths of 290, 320 and 420 px. The conversation scroll area extends to the bottom of the panel.

23. The exact text `click on the blank document for opeing new one` creates a current-tab chip without pressing Attach. On a local template gallery enforcing Trusted Types, the test checks that the cursor and outline are visible at the intended tile, the page is unchanged before approval, and the approved click is trusted. The fixture changes to an editor view. The mock model receives zero requests.
24. A missing Blank document control pauses without calling a model.
25. Removing the suggested tab chip keeps a command in plain chat. The animated mark appears while the response is pending and disappears on completion.
26. A model proposing immediate completion for a multi-step click request pauses without a successful action.

The template gallery and editor are synthetic browser fixtures. No signed-in Google Docs tab was opened and no real document was created. The live site's current markup and behavior remain unverified.

## Reviewed transfers and browser restarts

`node tests/transfer.mjs` uses an isolated Chromium profile and intercepts the two Google site URLs before any network request. The fixtures simulate an editable document, form fields, a rich text composer, a new question, a partial reply and a finished answer. External DNS resolution is disabled for the fixture profile. A separate mock model listens on loopback.

- The reported Gemini command starts an editable review. No new tab opens before approval. The labels option excludes populated field values. One approved multiline prompt reaches the synthetic Gemini editor, and only the stable answer comes back. The original Docs tab becomes active again. A separate fixture changes the draft after typing. Tykdo blocks the submission and offers no automatic retry.
- Inserting that reply requires a second review. The fixture checks the actual contents of the focused editor frame after trusted input. The reported Docs command with no prior answer waits for text and refuses to write into an unrelated input. Neither browser flow calls the mock model.
- Closing and relaunching Chromium with the same profile and a different tab restores a completed chat. The next model request includes the expected prior turns. Previously attached tabs and approvals are absent.
- Closing Chromium while a response is streaming preserves the question and partial response without resubmitting it. An explicit New task persists as a blank view. Disabling saved conversations keeps the next message out of local storage.

These tests do not verify the live Gemini UI, account permissions, signed-in Google Docs editor or cloud saves. The extension dispatches text to a checked editor target and asks the user to verify the result.

## Local inference

A baseline test reproduced an HTTP 403 from Ollama with the unpacked extension origin. With the approved Windows user-level `OLLAMA_ORIGINS` change and Ollama restart, this origin returned 200 and an unrelated extension origin remained blocked. The worker and streaming checks use synthetic geography questions. One earlier 32-token chat test hit the output limit. The current test uses 128 tokens and the panel offers Continue for capped text replies. Truncated proposals and interrupted streams still fail closed.

The packaged chat handler also answered three synthetic greetings in English using the installed Phi-3 model. The test checks English words and rejects the reported German and Chinese output patterns. This check samples the local model and cannot guarantee language adherence on every request.

Phi-3 did not consistently plan simple searches in preliminary testing. An unambiguous single search now uses a local plan. Complex tasks still depend on the selected model. No real Google Forms page was read or modified during these tests.

## Visual review

[Home, 370 px](preview.png) · [Narrow, 290 px](narrow.png) · [Reply detail](effort.png) · [Attachment](attachment.png) · [Chat](chat.png) · [Title menu](menu.png) · [History drawer](history.png) · [Details](details.png) · [Settings](settings.png) · [Settings, wide](settings-wide.png) · [Page offer](page-offer.png) · [Sharing](page-share.png) · [Action review](review.png) · [Browser command](command.png) · [Cursor](cursor.png) · [Click review](click-review.png) · [Loading](loading.png) · [Gemini review](gemini-review.png) · [Returned answer](gemini-reply.png) · [Docs review](docs-review.png)

The visual checks ran in an extension tab. Native tab-specific opens were checked separately. The installed Chrome toolbar and shortcut, live permission prompts, actual third-party provider compatibility, billing, local inference speed, microphone, accessibility audit and Web Store review still require separate validation. The suite does not exhaustively cover every gesture, dynamic site, site classification or browser failure mode.