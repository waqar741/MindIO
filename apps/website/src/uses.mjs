// One page for each job. Facts only: every line describes what the extension
// does in this version.
export const uses = [
  {
    id: "fill-forms",
    name: "Fill forms",
    short: "Applications, registrations and sign-ups, from details you gave it.",
    title: "Fill online forms automatically from your own details | Tykdo",
    description:
      "Tykdo fills forms in Chrome from details you give it. A missing detail stays empty and is reported. Works with a local model or an AI service you choose.",
    h1: "Fill forms from your own details",
    answer:
      "Open the form, open Tykdo and give it your details in a message, a file or the settings. It pairs each field with one of your details, copies the value and reads it back. A field without a matching detail stays empty, and Tykdo tells you which one.",
    say: "Fill this form. Full name: Asha Verma, Email: asha@example.com, City: Pune",
    get: [
      ["Name of participant", "Asha Verma"],
      ["E-mail address", "asha@example.com"],
      ["Town you live in", "Pune"],
      ["T-shirt size", ""],
    ],
    steps: [
      ["Give it your details", "Type them after the request, attach a text, CSV or JSON file, or save them once under Settings, Details."],
      ["Look at the list", "Every field is shown with its value and where the value came from. Change, untick or complete anything."],
      ["Fill", "Values are written and read back. If the page changes or rejects one, you see that."],
      ["Submit, if you asked", "“Fill this form and submit it” sends it, once. Without those words nothing is sent."],
    ],
    limits: [
      "Passwords, card numbers and file uploads are left to you.",
      "“I agree” boxes stay unticked unless you write “accept the terms”. Marketing boxes always stay unticked.",
      "An emergency contact or another person on the form is never filled with your own details.",
      "Forms inside a frame from another website need you.",
    ],
    questions: [
      ["Can it make up an answer?", "Not when it fills from your details. The model may only say which detail belongs to which field, and the program copies the value. Details the model finds in ordinary sentences are used only if they appear word for word in your text."],
      ["Does it handle forms with several steps?", "Yes, on Autopilot. It fills a step, presses Next and goes on. It stops if a step repeats or a required detail is missing."],
      ["What about a question such as “Why do you want this job?”", "Press +, then Consult. You see the prompt, send it to the AI you like, and the answer comes back as a draft for you to check."],
    ],
  },
  {
    id: "spreadsheet",
    name: "Spreadsheet to form",
    short: "One form for each row of a CSV, with a result for every row.",
    title: "Enter spreadsheet rows into a web form automatically | Tykdo",
    description:
      "Attach a CSV and Tykdo fills one web form for each row, up to 200 rows. It skips duplicates, never sends a row twice and reports the result of each one.",
    h1: "Enter a spreadsheet into a web form",
    answer:
      "Save the spreadsheet as CSV, attach it in Tykdo and write “Fill this form for every row and submit”. It fills and sends one form for each row, up to 200 rows, and then shows which rows were sent, refused or skipped.",
    say: "Fill this form for every row and submit",
    get: [
      ["Row 1, Asha Verma", "Sent"],
      ["Row 2, Ben Thomas", "Refused by the page: email not valid"],
      ["Row 3, Asha Verma", "Skipped, same as row 1"],
      ["Row 4, Chen Li", "Sent"],
    ],
    steps: [
      ["Prepare the CSV", "One heading row, then one row for each form. Clear headings such as Name or Email are matched without a model."],
      ["Open the empty form", "Tykdo returns to this address for every row."],
      ["Choose Autopilot", "Tick “Save and submit without asking” if it may send each form."],
      ["Read the result", "Each row has its own line. Rows that were refused show the page's own message."],
    ],
    limits: [
      "200 rows in one run.",
      "An empty cell stays empty. A value from another row is never used.",
      "After three failed rows in a row it stops. Resume goes on with the next row.",
      "If the page does not confirm clearly, the row is marked unclear and is not sent again.",
    ],
    questions: [
      ["Can I use an Excel file?", "Save it as CSV first. In Excel choose File, Save As, CSV UTF-8."],
      ["Can I leave while it works?", "Yes. The computer stays awake during the job. Keep Chrome open."],
      ["Is entering many forms allowed?", "That depends on the website. Use it for forms you are allowed to send, such as your own admin panel or a supplier portal, and read its rules first."],
    ],
  },
  {
    id: "seo",
    name: "SEO check",
    short: "What to fix on a page or a site, and a title and description to use.",
    title: "SEO check for a page or whole site, in Chrome | Tykdo",
    description:
      "Tykdo checks the SEO of the page you are on or up to 25 pages of a site, finds broken links and duplicate titles, and drafts a title and description.",
    h1: "Check the SEO of a page or a whole site",
    answer:
      "Write “Check the SEO of this page” or “Check the SEO of the whole site”. Fixed rules check titles, descriptions, headings, image texts, links and indexing. A site check reads up to 25 pages and also finds broken links and duplicate titles.",
    say: "Write the SEO title and description and fill them in",
    get: [
      ["Title", "How to season a clay teapot in four steps"],
      ["Description", "Boil it, soak it, dry it and brew once. Here is what each step does and how long it takes."],
      ["Publish", "Left for you"],
    ],
    steps: [
      ["Open the page", "It can be your live site, a test site or the editor of your content system."],
      ["Ask for the check", "The list starts with what matters most. Each line names the page and the problem."],
      ["Let it write", "In an editor it drafts a title and description from the text on the page and fills the fields."],
      ["Check and publish", "You read the draft. Publishing is always yours."],
    ],
    limits: [
      "It checks what is on your pages. It has no search volumes, rankings or backlinks.",
      "It follows links of the same site only and never opens Log out.",
      "It does not promise a place in search results. Nobody can.",
    ],
    questions: [
      ["Does the check need an AI?", "No. The rules are fixed. A model only drafts the title and description."],
      ["Does it work in WordPress?", "It is built for ordinary editor fields for title and description. This version was tested on test pages, not on a live WordPress site, so try it on one draft first."],
      ["Can it check a competitor's page?", "Yes, any page you can open. It only reads."],
    ],
  },
  {
    id: "repeat",
    name: "Repeat jobs",
    short: "Do it once. Run it again with new values, from a CSV or on a timer.",
    title: "Record a browser job and repeat it on a timer | Tykdo",
    description:
      "Record a job in Chrome once and Tykdo repeats it with new values, for each CSV row or on a timer. No AI is needed, so it is quick on any computer.",
    h1: "Do a browser job once, then let it repeat",
    answer:
      "Start a recording, do the job yourself and save it as an automation. Tykdo repeats the same steps with new values, once for each row of a CSV or on a timer: hourly, daily, Monday to Friday or weekly. It needs no AI, so nothing is sent anywhere.",
    say: "Record a new one on this tab",
    get: [
      ["Click", "New campaign"],
      ["Type", "Campaign name: changes each time"],
      ["Choose", "Goal: Traffic"],
      ["Click", "Save draft"],
      ["Publish", "Waits for you"],
    ],
    steps: [
      ["Record", "Do the job as usual. The steps appear as a list while you work."],
      ["Save", "Give it a name. Passwords and card numbers are never recorded."],
      ["Run", "Change the values, or attach a CSV for many."],
      ["Set a timer, if you like", "It runs in a tab in the background. If it needs you, the Tykdo icon shows “!”."],
    ],
    limits: [
      "Chrome must be open and the computer awake. A run more than an hour late is skipped.",
      "If the page has changed and a step is not found, it pauses. You do that step and it goes on.",
      "Budgets, paying and publishing always wait for you, also in an ads manager.",
      "Frames from another website, spreadsheets such as Google Sheets, and drag and drop are not recorded.",
    ],
    questions: [
      ["Can it make Meta ads?", "It can repeat the steps of an ad draft that you recorded. Budget and Publish wait for you. It was tested on a copy of such a form, not on a live ad account. Meta limits automated use, so check its rules; for large numbers use the Marketing API."],
      ["What if my internet is down at that time?", "The run fails and says so, and the next time is still set."],
      ["Are my values saved?", "The recorded values are part of the automation on your device, and you can change them. Values from a CSV are not kept in your history."],
    ],
  },
  {
    id: "read-write",
    name: "Read and write",
    short: "Summaries of a page, and drafts of replies, from any AI you like.",
    title: "Summarise a page and draft replies in Chrome | Tykdo",
    description:
      "Ask Tykdo to summarise the open page, find prices and dates, or draft a reply. Use a local model, an online service, or ChatGPT, Claude and Gemini by hand.",
    h1: "Read a page, write a reply",
    answer:
      "Write “Summarize this page in three points” and Tykdo reads the open page and answers beside it. For writing, it can use the model on your computer, an online service, or a prompt that you carry to ChatGPT, Claude, Gemini or Grok yourself.",
    say: "Read this page and list the prices, dates and names",
    get: [
      ["Price", "₹1,200 for each person"],
      ["Date", "Saturday 9 January, 10:00"],
      ["Name", "Meera Nair, workshop lead"],
    ],
    steps: [
      ["Open the page", "Tykdo reads only the tab where you opened it."],
      ["Ask", "Use your own words, or choose a starting point in the panel."],
      ["Go further", "Ask a second question, or turn the answer into a draft."],
      ["Use another AI, if you like", "Ask another AI shows the prompt first. You send it, and the answer comes back to be checked."],
    ],
    limits: [
      "A small local model can misread long pages. Check facts that matter on the page itself.",
      "Tykdo opens ChatGPT, Claude, Gemini and Grok, but does not operate those websites. Their terms restrict that.",
      "Hidden instructions in a page are reported and not followed.",
    ],
    questions: [
      ["Does the page go to an AI company?", "Only if you chose an online service. With Ollama the page text stays on your computer."],
      ["Which languages does it know?", "That depends on the model. The panel lets you choose the language of the answers."],
    ],
  },
];
