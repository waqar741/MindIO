# Tykdo agent: system design (0.9.3)

This describes the Chrome extension in `apps/chrome-extension/agent`. For the local worker and dashboard, see [ARCHITECTURE.md](ARCHITECTURE.md). For what is planned and measured, see [PLAN-FORM-AGENT.md](PLAN-FORM-AGENT.md).

## The main idea

**Code does the work. A model only answers small questions.** Small local models match and rewrite well, but they plan long jobs badly. In our test, a 4B model working step by step saved an empty ad draft every time. So each job with a known shape runs from a fixed plan in code:

| Job | What code does | What the model does |
|---|---|---|
| Fill a form | Reads fields, fits values, fills, reads back, moves to the next step, submits | Pairs a field with one of your details, or says none |
| Fill from a CSV | One form for each row, duplicates, results | Same as above, and only for labels it has not seen |
| SEO check | All rules, crawl, broken links, duplicates | Writes a suggested title and description |
| Saved automation | Everything | Nothing |
| Anything else | Allowed actions, checks, limits | Chooses the next step |

The last row needs a stronger model. Use a free or paid online service, or record the job once and repeat it.

```mermaid
flowchart LR
  P[Side panel] -->|start, one approval| W[Service worker]
  W --> R{Kind of job}
  R --> F[Form and CSV runner]
  R --> S[SEO runner]
  R --> A[Automation replay]
  R --> G[General agent loop]
  F & S & A & G --> K[Risk gate]
  K -->|allowed| C[Page control]
  K -->|not allowed| P
  C --> T[Your tab]
  F & S & G --> M[Model router]
  M -->|local task| L[Ollama on this computer]
  M -->|online task| O1[Chosen service] -->|limit reached| O2[Next saved service]
  W <--> D[(Storage on this device)]
```

## Working without questions

Autopilot replaces the question at each step with one approval: pressing Run while the panel shows “Autopilot”. The approval covers the attached site, any other sites you named, a time limit, a step limit, a cost limit and, if you ticked it, saving and submitting.

The risk gate (`src/tools/autopilot.ts`) is ordinary code. A model or a web page cannot change it.

| Always asks | Why |
|---|---|
| Pay, buy, upgrade, budgets, bids | Money |
| Publish, go live, boost, schedule, activate | Becomes public |
| Send, post, share, reply, invite | Other people see it |
| Delete, remove, discard, reset, cancel a plan | Hard to undo |
| Sign in or out, passwords, users, permissions | Account access |
| Agree, accept, consent, sign | Only you can agree |
| File uploads, and screenshots with an online model | You choose what leaves this computer |
| A button in a language it cannot check, or with no name | Unknown is not assumed safe |
| Text that is not in your message, unless you asked it to write | No invented content |
| A site you did not name | Outside the approval |

Two exceptions follow from your own words. “Fill this form **and send it**” allows that form’s send button. “**Accept the terms**” allows required terms boxes, but never marketing ones.

## Choosing a model

- A task that starts on a local model stays on this computer. It never moves online.
- An online task can move to the next online service you saved. This happens after a limit (429), no credit (402), a removed model (404), a server fault or a timeout. A wrong key is reported instead, because hiding it would leave you with a broken service.
- A service that is full rests until its own stated time, until midnight UTC for a daily limit, or for a minute if it does not say. A test that succeeds ends the rest.
- Free plans count tokens, so they get the same short page summary as a local model.
- “Ask another AI” sends one prompt that you can read and edit first. It works by API or by copy and paste. Tykdo opens ChatGPT, Claude, Gemini and Grok but does not operate those websites, because their terms restrict automated use. Answers come back as marked drafts.

## Memory

| What | Where | Kept | Limit |
|---|---|---|---|
| Running task | Session storage | Until Chrome closes | Newest 20 finished tasks |
| CSV rows and recorded text in a task | Session storage | Until Chrome closes. Never in history | 200 rows, 300 steps |
| Conversations | Local storage | As long as there is room, or the days you choose | Oldest go first at 75% of 10 MB |
| Learned form matches | Local storage, by site | Label and detail **names** only, never values | 100 sites, 200 fields each |
| Automations | Local storage | Until you delete them | Includes typed text you can change |
| Schedules | Local storage and Chrome alarms | Until you turn them off | One for each automation |
| Saved details, API keys | Local storage | Until you delete them | Details are not encrypted. Keys can be, with a passphrase |

**RAM on a 16 GB computer.** Only one model stays loaded. Changing the model unloads the old one. The panel warns before a run if the free memory looks too small for the model. An idle model unloads after 30 minutes. While Autopilot works, the computer is kept from sleeping.

## The page beside the panel

`src/sidepanel/page.ts` follows the tab that owns the panel. Chrome gives its address only with access: from the toolbar click, for one site, or for every site if the person allows that once. A page is then `web`, `locked` or `internal`. For a locked page Chrome's refusal to run an empty function tells an ordinary site from one of its own pages. Nothing on a page is read until a request needs it.

Access to every site is a Chrome permission, not a wider job. A job keeps to its own site and those the person named (`inScope`), and blocked domains stay blocked.

Page text goes to an online service only after a yes for that service. The answers are kept under `shares` and shown in Settings, Pages. A saved online service that takes over at a limit follows the separate switch under Services.

## New versions

Installed from a file, the extension gets no updates from Chrome. While the panel is open, it reads `https://tykdo.vercel.app/version.json` at most once a day, or an hour after a failure. The reply is accepted only if it is a version number. The button always opens the fixed update page, so a changed reply cannot send anyone elsewhere. Nothing is downloaded or installed by itself. The request has no cookies, no referrer and no user data. **Settings, Version** has the switch. A copy from the Chrome Web Store never asks, because Chrome updates it.

## Edge cases

| Case | What happens |
|---|---|
| Form over several steps | Fills each one, presses Next, stops if a step repeats or does not move |
| Required detail is missing | Left blank, named in the report, not submitted |
| Page rejects a value | The page’s own message is reported |
| No clear confirmation after submit | Reported as unclear. Never sent a second time |
| Same CSV row twice | Second one skipped |
| Three CSV rows in a row fail | Stops. Resume continues with the next row |
| Empty CSV cell | Stays empty. Never uses a recorded value |
| Scripted dropdown | Opened, read, matched, chosen and checked |
| Two people on one form | Another person’s fields only accept details about that person |
| Unclear date such as 03/04/2026 | Left for you |
| “Are you sure?” box | Answered with Cancel, reported, paused |
| “Leave this page?” between CSV rows | Accepted, because the row is finished |
| Sign-in page, CAPTCHA, one-time code | Paused for you. Never solved or bypassed |
| Password and card fields | Never read, filled or recorded |
| Page moves to another site | Stops, unless you named that site |
| Hidden instructions in a page | Warned, even on Autopilot |
| Page changed since it was read | Read again. Stops after three changes |
| Same step repeated, or back and forth | Stops |
| Automation step not found | Pauses. You do that step, and it goes on from the next |
| Chrome restarts the worker | Autopilot continues only if nothing was in progress on the page |
| Chrome closes | The task ends. Nothing resumes by itself |
| Computer offline | Says so and suggests a local model |
| Free limit reached | Moves to the next service or says when to try again |
| Tab closed | Task stops |
| Scheduled job is due | Runs in its own background tab, on Autopilot rules. The tab closes if all went well |
| Scheduled job over an hour late | Skipped and noted, so old work never runs by surprise |
| Earlier scheduled run still needs you | The next one is skipped. The toolbar icon shows “!” |
| Scheduled job fails | The next time was already set, so the schedule goes on |
| Storage full | Oldest conversations removed, then saved again |

## Known limits

- Frames from another site, canvas apps such as spreadsheets and maps, and drag and drop need you.
- The recorder does not see frames, or anything done while a page is still loading.
- The list of risky words is English. In another language it asks more often.
- A button with a harmless name can still do harm. Try a new site at “Ask at each step” first.
- Some sites, Meta included, limit automated use of their pages. Check the rules of an account you depend on. Meta’s Marketing API is the supported way to run ads in bulk.
- The SEO check covers the page itself. It cannot see rankings, backlinks or search volume.
- Scheduled jobs run only while Chrome is open and the computer is awake. Only saved automations can be scheduled, with their recorded values and not a CSV.
