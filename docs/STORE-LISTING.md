# Chrome Web Store: text to paste

The package is `npm run package` in `apps/chrome-extension/agent`. Nothing here has been submitted. Fill the parts in [square brackets] first.

**Name:** Tykdo

**Summary (115 of 132 characters):** Fills forms from your details, checks SEO and repeats browser jobs. Runs on your own computer, or an AI you choose.

**Category:** Workflow and planning. **Language:** English.

## Description

Tykdo does routine browser work on the tab where you open it.

FILL FORMS WITHOUT INVENTED ANSWERS
Give it your details in a message, a file or the settings. It pairs each field with one of them and copies the value. If a detail is missing, the field stays empty and it tells you.

ENTER A SPREADSHEET
Attach a CSV and it fills one form for each row, up to 200 rows, and reports each result.

CHECK SEO
It reads a page or up to 25 pages of a site, lists what to fix, finds broken links, and can write a title and description into your editor.

REPEAT A JOB
Do it once while it records. Then run it again with new values, from a CSV or on a timer. This needs no AI.

CHOOSE WHERE THE THINKING HAPPENS
Use Ollama on your own computer, with nothing sent to an AI company. Or add a key for a service such as Groq, OpenRouter or Gemini.

STAY IN CHARGE
It asks before each step, or you approve a whole job once. Paying, publishing, sending, deleting and changing an account always ask, unless you wrote it in your request. Press Escape on the page to stop.

GOOD TO KNOW
A local model needs about 16 GB of memory and a download of about 2.5 GB. Online services need a key from that company and have their own limits and prices. Some websites restrict automated use, so check their rules.

## Single purpose

Carry out browser tasks that the person asks for on tabs they choose.

## Why each permission is needed

| Permission | Reason |
|---|---|
| `sidePanel` | The whole interface is in the side panel |
| `activeTab` | Reads and works on the tab where the person opens Tykdo |
| `scripting` | Reads fields and text on that tab and fills in values |
| `debugger` | Sends real mouse and keyboard input to the chosen tab. Many forms ignore scripted input. Attached only during a step, and Chrome shows its own banner |
| `storage` | Keeps settings, conversations and automations on the device |
| `alarms` | Starts an automation at the time the person set |
| `tabGroups` | Marks the tabs in use so they are easy to see |
| `power` | Keeps the computer awake during a job the person started |
| `system.memory` | Warns before a local model that would not fit in free memory |
| Optional access to websites | Not given at installation. The person allows one site, or every site once so that Tykdo can use the page they are on. It learns the address of the page beside the panel, and reads the page only for a request about it. Also needed to reach the AI service the person chose |

**Remote code:** none. Everything that runs is in the package.

## Data use answers

- Website content: **yes**, read on the tabs the person chooses, to do the task they asked for.
- Personally identifiable information: **yes**, details the person enters to fill forms.
- Authentication information: **yes**, API keys the person adds, kept on the device and sent only to that service.
- Health, financial, location, web history, user activity: **no**.
- Sold to third parties: **no**. Used for anything other than the single purpose: **no**. Used for credit decisions: **no**.
- Data goes to an AI service only if the person sets one up and uses it. There is no Tykdo server.

**Privacy policy address:** [your domain]/privacy/

## Pictures

Store icon: `public/icon128.png`. Five screenshots of 1280 × 800 and tiles of 440 × 280 and 1400 × 560: see the `store-` lines in [`brand/image-prompts.csv`](../brand/image-prompts.csv).

## Before you send it

- [ ] Test on Windows with a normal Chrome profile
- [ ] Test on the real sites you care about
- [x] Publish the website: https://tykdo.vercel.app, privacy address https://tykdo.vercel.app/privacy/
- [x] Add the publisher name
- [ ] Add a contact address. The owner chose none for the website; check what the store needs before sending it in
- [ ] Expect a longer review: `debugger` and wide optional access get a closer look
