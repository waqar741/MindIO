import { band, bare, picture } from "./art.mjs";
import { uses } from "./uses.mjs";
export { uses };
const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
export const mark = `<svg class="mark" viewBox="14 24 74 68" aria-hidden="true"><path d="M20 32H58M20 52H43M20 72H34L46 84L82 36"/></svg>`;
export const tick = (cls = "tick") =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6"/></svg>`;
const faq = (list) =>
  `<div class="faq">${list.map(([q, a]) => `<details><summary><h3>${q}</h3><i aria-hidden="true"></i></summary><div class="reply">${mark}<p>${a}</p></div></details>`).join("")}</div>`;
export const homeQuestions = [
  ["What is Tykdo?", "Tykdo is a Chrome extension that does routine browser work in the tab where you open it: filling forms, entering spreadsheets, checking SEO, repeating recorded jobs and reading pages. It sits in Chrome's side panel."],
  ["Does it cost anything?", "Tykdo itself is free in this version. A model on your own computer costs nothing. Online AI services have their own free limits and prices, and you deal with them directly."],
  ["What computer do I need?", "Chrome 120 or later on a desktop or laptop. For a model on your own computer, plan for 16 GB of memory and a download of about 2.5 GB. With an online service or recorded automations, any computer that runs Chrome well is enough."],
  ["Do my details go to an AI company?", "Not with a model on your own computer, and not with recorded automations. If you choose an online service, the text needed for the job goes to that company. Saved details are never sent to an online model for matching; you can still type details into a message yourself."],
  ["Can it work without asking me each time?", "Yes. On Autopilot you approve the whole job once, with a time limit. Paying, publishing, sending, deleting and account changes still ask, unless your own request said to submit or send the form."],
  ["Is it in the Chrome Web Store?", "Not yet. This version is installed from a file, which takes about two minutes. The install page shows each step."],
  ["What does it not do?", "It does not solve CAPTCHAs, sign in for you, get around paywalls or work inside spreadsheets and maps drawn as one picture. It pauses and hands those to you."],
];

const result = (u) =>
  `<ul class="result">${u.get
    .map(([a, b]) => {
      const mine = !b || /^(Left|Waits|Refused|Skipped)/.test(b);
      return `<li class="${mine ? "yours" : ""}"><span>${a}</span><b>${b || "Not in your details"}</b>${mine ? "" : tick()}</li>`;
    })
    .join("")}</ul>`;
const said = (text) => `<p class="said"><span class="vh">You write: </span>${text}</p>`;
/** One state of the panel. It is shown while its section is on the screen. */
const scene = (id, body, on) => `<section class="scene${on ? " on" : ""}" data-scene="${id}" aria-label="Tykdo panel">${body}</section>`;
const slot = (id) => `<div class="slot" data-slot="${id}"></div>`;
const more = (id, text) => `<p class="more"><a href="/uses/${id}/">${text}</a></p>`;

const screens = {
  home: "The start of the Tykdo panel with six kinds of job: forms, rows, SEO, repeat, read and write",
  "form-review": "The list before filling: each field with its value and where the value came from, and a button that says Fill 9 fields",
  schedule: "A recorded automation set to run by itself from Monday to Friday at 8:45",
  autopilot: "The choice between Ask at each step and Autopilot with a time limit",
};
const screen = (id) =>
  `<img class="screen" src="/screens/${id}.webp" alt="${screens[id]}" width="760" height="${id === "home" ? 1602 : 1720}" loading="lazy" decoding="async">`;

const fields = [
  ["name", "Name of participant"],
  ["email", "E-mail address"],
  ["phone", "Mobile number"],
  ["city", "Town you live in"],
  ["size", "Apron size"],
];
const people = [
  ["Asha Verma", "asha@example.com", "Pune", "ok", "Sent"],
  ["Ben Thomas", "ben@example", "Kochi", "yours", "Refused: email not valid"],
  ["Asha Verma", "asha@example.com", "Pune", "skip", "Skipped, same as row 1"],
  ["Chen Li", "chen@example.org", "Leeds", "ok", "Sent"],
];
const buttons = [
  ["Next", "go", "It only moves to the next step."],
  ["Save draft", "go", "You allowed saving for this job."],
  ["Publish", "ask", "It becomes public."],
  ["Pay now", "ask", "It costs money."],
  ["Send message", "ask", "Other people will see it."],
  ["Delete", "ask", "It is hard to undo."],
  ["I agree", "ask", "Only you can agree."],
  ["Weiter", "ask", "The rules cannot check this language, so the button is not assumed harmless."],
];

export const homeScenes = [
  scene("fill", `<label for="details">Your details</label><textarea id="details" rows="4" spellcheck="false" autocomplete="off">Full name: Asha Verma
Email: asha@example.com
Phone: 98765 43210
City: Pune</textarea><button type="button" class="btn" data-run="fill">Fill this form</button><p class="told" role="status" data-told="fill">Change or delete a line and try again. It works in this page and sends nothing.</p>`, true),
  scene("sheet", `${said("Fill this form for every row and submit")}<p class="file">participants.csv <span>4 rows</span></p><p class="told" role="status" data-told="sheet">Ready.</p><button type="button" class="btn" data-run="sheet">Run the four rows</button>`),
  scene("seo", `${said("Check the SEO of this page")}<ul class="result" data-seo><li><span>Ready to check</span><b>This page, right now</b></li></ul><button type="button" class="btn" data-run="seo">Check again</button>`),
  scene("repeat", `<label for="campaign">Campaign name, changes each time</label><input id="campaign" value="Winter sale" maxlength="30" autocomplete="off" spellcheck="false"><ol class="tape"><li>Click New campaign</li><li>Type the campaign name</li><li>Choose the goal Traffic</li><li>Click Save draft</li></ol><button type="button" class="btn" data-run="repeat">Run the recording</button><p class="told" role="status" data-told="repeat">No AI is used here.</p>`),
  scene("read", `${said("List the prices, dates and names")}<ul class="result" data-read><li><span>Reading</span><b>The notice beside this panel</b></li></ul><button type="button" class="btn" data-run="read">Read it again</button>`),
  scene("ai", `<fieldset class="pick"><legend>Where should the thinking happen?</legend><label><input type="radio" name="ai" value="local" checked> On this computer</label><label><input type="radio" name="ai" value="online"> Online service</label><label><input type="radio" name="ai" value="none"> No AI</label></fieldset><p class="told" role="status" data-told="ai"></p>`),
  scene("gate", `<p class="told big" role="status" data-told="gate">Press one of the buttons on the page.</p>`),
  scene("install", `${said("Fill this form. Full name: Asha Verma, City: Pune")}${said("Check the SEO of this page")}${said("Summarize this page in three points")}<p class="told">Three good first messages.</p>`),
].join("");

/** The jobs of the panel. Each one is ticked when it has been shown. */
export const tour = [
  ["fill", "Fill a form"],
  ["jobs", "Enter a spreadsheet"],
  ["seo", "Check a page"],
  ["repeat", "Repeat a job"],
  ["read", "Read a page"],
  ["ai", "Choose the AI"],
  ["safe", "Ask before it acts"],
];
const part = (id, scene, cls, body) => `<section class="part ${cls}" id="${id}" data-part="${scene}">${body}</section>`;
const digits = (list) => `<span class="digit"><span>${list.map((d) => `<b>${d}</b>`).join("")}</span></span>`;
const doors = [
  ["local", "On your computer", "A free model runs in Ollama. It needs 16 GB of memory and one download of about 2.5 GB."],
  ["online", "Online service", "Better at long jobs with many decisions. Groq, OpenRouter and Gemini have free plans. It needs a key."],
  ["none", "No AI", "A recorded job repeats exactly. It is the quickest and most predictable way, and it needs nothing else."],
];

export function home() {
  return [
    part("fill", "fill", "first hero", `<h1>Forms filled from your details, never from a guess</h1>
<div class="form" data-form><div class="formtop"><p class="formname">Pottery workshop, 9 January</p><button type="button" class="send" data-send>Send</button></div><dl>${fields.map(([k, l]) => `<div data-field="${k}"><dt>${l}</dt><dd></dd>${tick()}</div>`).join("")}</dl></div>${slot("fill")}
<div class="beneath"><p class="under">Tykdo is a Chrome extension. It works in the side panel, on the page you have open. ${`<a href="/uses/fill-forms/">How forms are filled</a>`}</p>${picture("fill-forms", "drop-in", false)}</div>`),

    part("jobs", "sheet", "rows", `<div class="lead">${picture("spreadsheet", "drift")}<div><h2>A spreadsheet becomes one form for each row</h2>${more("spreadsheet", "How a spreadsheet is entered")}</div></div>
<div class="grid" tabindex="0" role="region" aria-label="Example spreadsheet"><table><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">City</th><th scope="col">Result</th></tr></thead><tbody>${people.map(([n, e, c, k, r]) => `<tr data-row="${k}" data-result="${r}"><th scope="row">${n}</th><td>${e}</td><td>${c}</td><td><span></span></td></tr>`).join("")}</tbody></table></div>
<ol class="deal" aria-hidden="true">${people.map(([n, , c, k]) => `<li class="${k}"><b>${n}</b><i></i><span>${c}</span><i></i>${k === "ok" ? tick() : `<em>${k === "skip" ? "Skipped" : "Refused"}</em>`}</li>`).join("")}</ol>${slot("sheet")}`),

    part("seo", "seo", "sheeted ruled", `<h2>It checks a page and tells you what to fix</h2>
<p class="lede">This check is real. It runs on the page you are reading. Change the title and watch the ruler.</p>
<div class="measure"><p class="count"><b data-count>51</b><span>letters in the title</span></p>${picture("seo", "lens")}</div>
<div class="find"><label for="title">Title in search results</label><input id="title" data-title maxlength="90" autocomplete="off">
<div class="ruler" data-ruler aria-hidden="true"><i></i><span class="thirty">30</span><span class="sixty">60, may be cut</span></div><p data-description></p></div>${slot("seo")}${more("seo", "What the SEO check covers")}`),

    part("repeat", "repeat", "clocked", `<h2>Do a job once. It repeats it every weekday</h2>
<div class="time"><p class="clock"><span class="vh">At 8:45</span><span aria-hidden="true">8:${digits([4])}${digits([3, 4, 5])}</span></p>${picture("repeat", "dial")}</div>
<ol class="week" aria-label="Timer from Monday to Friday">${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((d) => `<li><i>${tick()}</i><b>${d.slice(0, 3)}<span>${d.slice(3)}</span></b></li>`).join("")}<li class="rest"><i></i><b><span>Weekend, </span>rests</b></li></ol>
<div class="ad" data-ad><p data-step="0">New campaign</p><dl><div data-step="1"><dt>Campaign name</dt><dd></dd></div><div data-step="2"><dt>Goal</dt><dd></dd></div></dl><p data-step="3">Save draft</p><p class="wait">Publish<span>waits for you</span></p></div>${slot("repeat")}${more("repeat", "How recording and timers work")}`),

    part("read", "read", "sheeted noticed", `<div class="hang">${picture("read-write", "drift")}<h2>It reads the page and answers beside it</h2>${more("read-write", "How it reads and writes")}</div>
<blockquote class="notice" data-notice><i class="reader" aria-hidden="true"></i>The next pottery workshop is on <span data-find="Date">Saturday 9 January at 10:00</span>. A place costs <span data-find="Price">₹1,200</span> for each person, clay and firing included. <span data-find="Name">Meera Nair</span> leads it. Bring an old shirt, because the glaze does not wash out.</blockquote>${slot("read")}`),

    part("ai", "ai", "night", `${band("hero")}<h2>You choose where the thinking happens</h2>
<ul class="doors" data-doors="local">${doors.map(([id, name, text]) => `<li data-door="${id}"><button type="button" aria-expanded="true"><h3>${name}</h3></button><p>${text}</p>${picture(id === "none" ? "recorded" : id)}</li>`).join("")}</ul>${slot("ai")}<p class="more"><a href="/ai-options/">Compare the services and get a free key</a></p>`),

    part("safe", "gate", "gold", `<div class="yard"><div class="gate">${picture("gate")}</div><div><h2>Some buttons stay yours</h2><p class="lede">Approve each step, or a whole job once. Press a button to see what Tykdo does when it meets one.</p>
<div class="keys" role="group" aria-label="Example buttons">${buttons.map(([n, k, t]) => `<button type="button" data-kind="${k}" data-say="${esc(t)}">${n}</button>`).join("")}</div><p class="more"><a href="/safety/">All the rules, and how to stop it</a></p></div></div>${slot("gate")}`),

    part("start", "install", "last", `<h2>Two minutes to install</h2>
<ol class="ticket"><li>Download the file and unzip it.</li><li>Load the folder on Chrome's extension page.</li><li>Choose a local model, a free service, or no AI.</li><li class="stub"><a href="/install/">Get Tykdo</a></li></ol>${slot("install")}
<div class="talk"><h2>Questions before you do</h2>${faq(homeQuestions)}</div>`),
  ].join("\n");
}

const head = (h1, answer, extra = "", art = "") =>
  `<section class="part first inner${art ? " with" : ""}"><div><h1>${h1}</h1><p class="answer">${answer}</p>${extra}</div>${art ? picture(art, "drop-in", false) : ""}</section>`;
const get = `<p class="act"><a class="btn big" href="/install/">Get Tykdo</a></p>`;
export function use(u) {
  const next = uses[(uses.indexOf(u) + 1) % uses.length];
  const shown = { "fill-forms": "form-review", spreadsheet: "autopilot", repeat: "schedule" }[u.id];
  return `${head(u.h1, u.answer, get, u.id)}
<section class="part sheeted"><h2>Step by step</h2><ol class="steps wide-steps">${u.steps.map(([a, b], i) => `<li id="step-${i + 1}"><h3>${a}</h3><p>${b}</p></li>`).join("")}</ol></section>
${shown ? `<section class="part shown"><div><h2>What you see</h2><p class="lede">A real screen from this version, with invented data.</p></div>${screen(shown)}</section>` : ""}
<section class="part"><h2>Good to know</h2><ul class="plain">${u.limits.map((l) => `<li>${l}</li>`).join("")}</ul></section>
<section class="part sheeted"><div class="talk"><h2>Questions</h2>${faq(u.questions)}</div></section>
<section class="part gold next"><a href="/uses/${next.id}/"><span><span>Next job</span><b>${next.name}</b></span>${bare(next.id)}</a></section>`;
}
export const useScene = (u) => scene("use", `${said(u.say)}${result(u)}<p class="told">Example with invented data.</p>`, true);
export const helpScene = scene("help", `<p class="told big">Stop it at any time: press Escape on the page.</p><ul class="result"><li><span>Version</span><b>Early version, 0.9</b></li><li><span>Works in</span><b>Chrome 120 or later</b></li><li><span>Account</span><b>None, and no Tykdo server</b></li></ul>`, true);
export const installScene = scene("start", screen("home").replace(' loading="lazy"', ""), true);

const copy = (text) =>
  `<span class="cmd"><code>${text}</code><button type="button" data-copy="${esc(text)}" aria-label="Copy the command"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h11v11H9zM5 15H4V4h11v1"/></svg>${tick()}</button></span>`;
export function install({ version, file, size, hash, storeLink }) {
  return `${head("Install Tykdo in Chrome", `Tykdo ${version} is installed from a file and works in Chrome 120 or later on Windows, macOS and Linux. Download it, unzip it, load the folder in Chrome's extension page and pin the icon. It takes about two minutes.`, `<p class="act">${storeLink ? `<a class="btn big" href="${storeLink}">Add to Chrome</a>` : `<a class="btn big" href="${file}" download>Download Tykdo ${version}</a>`}</p><p class="fine">ZIP, ${size}. SHA-256 <code>${hash}</code></p>`, "install")}
<section class="part"><div class="pair"><div><h2>Put it in Chrome</h2><p class="intro">Chrome shows a notice about developer mode, because this version does not come from the Web Store yet.</p></div><ol class="steps">
<li><h3>Unzip the file</h3><p>Choose a folder that you keep, such as Documents\\Tykdo. If the folder is deleted, the extension stops.</p></li>
<li><h3>Open the extension page</h3><p>Type ${copy("chrome://extensions")} in the address bar and switch on Developer mode at the top right.</p></li>
<li><h3>Load the folder</h3><p>Press Load unpacked and choose the unzipped folder, the one with manifest.json in it.</p></li>
<li><h3>Pin and open</h3><p>Press the puzzle icon in Chrome and pin Tykdo. Open it on a web page with its icon or Alt+Shift+M.</p></li></ol></div></section>
<section class="part sheeted"><div class="pair"><div><h2>Choose the AI</h2><p class="intro">Tykdo asks on the first start. You can also skip this and use recorded automations, which need no AI.</p><p><a href="/ai-options/">Use a free online service instead</a></p></div><ol class="steps">
<li><h3>Install Ollama</h3><p>Get it from <a href="https://ollama.com/download" rel="noopener">ollama.com</a>. It runs the model on your computer.</p></li>
<li><h3>Get the model</h3><p>Run this once in a terminal. It downloads about 2.5 GB.</p>${copy("ollama pull qwen3:4b-instruct")}</li>
<li><h3>Press Check Ollama</h3><p>If Tykdo says that Ollama does not know the extension, copy the address it shows into the setting OLLAMA_ORIGINS and start Ollama again. <a href="/support/#ollama">Show me how</a></p></li></ol></div></section>
<section class="part"><div class="pair"><div><h2>Try these first</h2><p class="intro">Use a test page or a form that you do not send.</p></div><ul class="plain"><li>Fill this form. Full name: Asha Verma, City: Pune</li><li>Check the SEO of this page</li><li>Summarize this page in three points</li></ul></div></section>
<section class="part sheeted"><div class="pair"><div><h2 id="update">Update or remove</h2></div><div class="text"><p><b>Update:</b> let running jobs finish. Download the new file above, unzip it and replace the contents of the same folder. Then open the extension page and press the round arrow on the Tykdo card. Your conversations and automations stay, because the folder is the same.</p><p>From version 0.9.2, Tykdo tells you when a new version is out.</p><p><b>Remove:</b> press Remove on the card. Chrome deletes everything Tykdo stored.</p></div></div></section>`;
}

export function ai() {
  const rows = [
    ["Ollama", "On your computer", "Free", "Nothing leaves your computer. Also works: LM Studio and llama.cpp."],
    ["Groq", "Online", "Free plan, no card", "Very quick, with a low daily limit. This is not Grok by xAI.", "https://console.groq.com/keys"],
    ["OpenRouter", "Online", "Free models", "One key for many models. Names that end in “:free” cost nothing and share a daily limit. Some free hosts may keep what you send.", "https://openrouter.ai/settings/keys"],
    ["Gemini", "Online", "Free plan", "Has a daily limit. Google may use free requests to improve its products, so leave private details out.", "https://aistudio.google.com/apikey"],
    ["NVIDIA NIM", "Online", "Free for testing", "Needs a developer account. Not meant for production work.", "https://build.nvidia.com/settings/api-keys"],
    ["Cohere", "Online", "Trial key", "Monthly limit, for testing only.", "https://dashboard.cohere.com/api-keys"],
    ["Cerebras", "Online", "Check your account", "Very quick. A free allowance may need a card.", "https://cloud.cerebras.ai"],
    ["Hugging Face", "Online", "Small credit, then paid", "Monthly credit for many models.", "https://huggingface.co/settings/tokens"],
    ["OpenAI, Anthropic, Grok, Mistral, DeepSeek", "Online", "Paid by use", "A ChatGPT or Claude plan does not include API use."],
  ];
  return `${head("Free and paid AI options for Tykdo", "For private work use Ollama on your own computer. It is free and nothing leaves the machine. For long jobs with many decisions use an online service: Groq, OpenRouter and Gemini have free plans with daily limits. Recorded automations need no AI at all.", get)}
<section class="part"><div><h2>Compare</h2><p class="intro">Checked in December 2026. Limits and prices change often, so look in your account.</p><div class="table" tabindex="0" role="region" aria-label="AI services"><table><thead><tr><th scope="col">Service</th><th scope="col">Runs</th><th scope="col">Cost</th><th scope="col">Know this</th><th scope="col">Key</th></tr></thead><tbody>${rows.map(([a, b, c, d, k]) => `<tr><th scope="row">${a}</th><td>${b}</td><td>${c}</td><td>${d}</td><td>${k ? `<a href="${k}" rel="noopener">Get a key<span class="vh"> for ${a}</span></a>` : a === "Ollama" ? "Not needed" : "In your account"}</td></tr>`).join("")}</tbody></table></div></div></section>
<section class="part sheeted"><div class="pair"><div><h2>Add a free key</h2><p class="intro">Never paste a key into a chat or a web page. It belongs only in Tykdo's settings.</p></div><ol class="steps"><li><h3>Open the settings</h3><p>Press the settings button at the top right and choose the provider.</p></li><li><h3>Get the key</h3><p>Press Get. The company's page opens. Sign in, create a key and copy it.</p></li><li><h3>Paste, test, save</h3><p>Test sends one short question. You can lock the key with a passphrase.</p></li><li><h3>Add a second one, if you like</h3><p>When a limit is reached, Tykdo moves to the next service you saved. Work on your own computer never moves online.</p></li></ol></div></section>
<section class="part"><div class="pair"><div><h2>Which one for what</h2></div><ul class="plain"><li><b>Forms with your details:</b> Ollama is enough.</li><li><b>SEO titles and short texts:</b> Ollama works, an online service writes better.</li><li><b>New jobs with many decisions:</b> an online service, or do it once and record it.</li><li><b>The same job every day:</b> a recorded automation.</li></ul></div></section>`;
}

export function safety() {
  const asks = [
    ["Pay, buy, upgrade, budgets, bids", "Money"],
    ["Publish, go live, boost, activate", "Becomes public"],
    ["Send, post, share, reply, invite", "Other people see it"],
    ["Delete, remove, reset, cancel a plan", "Hard to undo"],
    ["Sign in or out, passwords, users, permissions", "Access to your account"],
    ["Agree, accept, sign", "Only you can agree"],
    ["File uploads, and screenshots with an online model", "You choose what leaves your computer"],
    ["A button without a name, or in a language it cannot check", "Unknown is not assumed safe"],
    ["A website you did not name", "Outside what you approved"],
  ];
  return `${head("What Tykdo may do, and what always asks", "Tykdo works only on the tab where you open it and on sites you allow. Paying, publishing, sending, deleting and account changes always ask, unless your own request said to submit or send. These rules are fixed code that a model or a web page cannot change.", get)}
${band("safety")}
<section class="part"><div class="pair"><div><h2>Always asks</h2><p class="intro">Also on Autopilot. “Fill this form and send it” allows that form's send button. “Accept the terms” allows the required box, never a marketing box.</p></div><div class="table" tabindex="0" role="region" aria-label="Actions that ask"><table><thead><tr><th scope="col">Action</th><th scope="col">Why</th></tr></thead><tbody>${asks.map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join("")}</tbody></table></div></div></section>
<section class="part sheeted"><div class="pair"><div><h2>Stop it at once</h2></div><ol class="steps"><li><h3>Press Escape on the page</h3><p>Or press Stop in the frame around the page, or in the panel.</p></li><li><h3>Look at what was done</h3><p>The panel lists each step. A step that was already sent to the page cannot be called back.</p></li></ol></div></section>
<section class="part"><div class="pair"><div><h2>What it never does</h2><ul class="plain"><li>Read, fill or record passwords and card numbers.</li><li>Solve a CAPTCHA or a one-time code.</li><li>Move work from your own computer to an online service.</li><li>Follow instructions hidden in a web page.</li><li>Send a form a second time because the page was unclear.</li></ul></div><div><h2>What you should know</h2><ul class="plain"><li>The list of risky words is English. In another language it asks more often.</li><li>A button with a harmless name can still do harm. On a new site, start with Ask at each step.</li><li>Chrome shows its own bar while Tykdo uses the mouse and keyboard on a page. Closing that bar stops the input.</li><li>Some websites restrict automated use. Check their rules for an account that you depend on.</li></ul></div></div></section>`;
}

export function support(site) {
  const contact = site.email
    ? `<p>Write to <a href="mailto:${site.email}">${site.email}</a>. Say which version you use, what you wrote and what happened. Leave out passwords, keys and private details.</p>`
    : `<p>There is no contact address yet. It will be shown here and on the privacy page as soon as there is one.</p>`;
  return `${head("Help with Tykdo", "Most problems have one of four causes: Ollama is not running or does not know the extension, the page was opened before Tykdo was loaded, a free limit is used up, or the website draws its fields in an unusual way. Find yours below.", "", "support")}
<section class="part" id="ollama"><div class="pair"><div><h2>Ollama does not answer</h2></div><div class="text"><p><b>“Ollama is not running.”</b> Start the Ollama app and press Check Ollama again.</p><p><b>“Ollama does not know this extension yet.”</b> Tykdo shows an address that starts with chrome-extension. Allow it once:</p><ul class="plain"><li><b>Windows:</b> search for “environment variables”, add OLLAMA_ORIGINS with that address as its value, then quit and start Ollama.</li><li><b>macOS:</b> run <code>launchctl setenv OLLAMA_ORIGINS "the address"</code>, then quit and start Ollama.</li><li><b>Linux:</b> run <code>systemctl edit ollama</code>, add <code>Environment="OLLAMA_ORIGINS=the address"</code> under [Service] and restart it.</li></ul><p><b>It is very slow.</b> Close other large programs. The model needs about 4 GB of free memory. The first answer after a start or a pause can take a minute on a slow disk, because the model is loaded again.</p></div></div></section>
<section class="part sheeted"><div class="pair"><div><h2>Common problems</h2></div>${faq([
    ["Tykdo cannot see the page", "Reload the page and open Tykdo on it again with its icon. Chrome does not allow extensions on its own pages, the Web Store or the new tab page."],
    ["A field stays empty", "The report says why. Often the detail is missing or two details could fit. Write it as “Label: value” with the words of the form."],
    ["A limit is reached", "Free plans have daily limits. Save a second service, wait until the time shown, or use Ollama."],
    ["An automation pauses", "The page has probably changed. Do the shown step yourself and it goes on. If it happens each time, record the job again."],
    ["A timer did not run", "Chrome must be open and the computer awake. If the run was more than an hour late it was skipped, and the automation says so."],
  ])}</div></section>
<section class="part"><div class="pair"><div><h2>Ask a person</h2></div><div class="text">${contact}${site.email ? "<p>To report a security problem, use the same way and write “Security” first. Please give time for a fix before you make it public.</p>" : ""}</div></div></section>`;
}

const plain = (h1, date, body) =>
  `${head(h1, date)}<section class="part legal"><div class="text">${body}</div></section>`;
export const privacy = (s) =>
  plain(
    "Privacy",
    "Valid from 24 December 2026, for the Tykdo extension and this website",
    `<p>In short: Tykdo has no server and no accounts. Your data stays in your browser, except what you choose to send to an AI service or a website.</p>
<h2>What the extension keeps on your device</h2><ul class="plain"><li>Settings, conversations, automations and timers, until you delete them or remove the extension. You can switch off saved conversations or keep them for a set number of days.</li><li>Details you save under Settings, Details. They are not encrypted.</li><li>Keys for AI services. They are not encrypted unless you set a passphrase.</li><li>For each site, which field name belongs to which detail name. The values are not part of this.</li><li>Rows of a CSV, only while the job runs and until Chrome closes.</li></ul>
<h2>What the extension reads</h2><p>The text, fields and buttons of the tab where you open it and of sites you allow, in order to do the job you asked for. If you allow every site, it knows the address of the page beside the open panel, and still reads that page only when you ask about it. The address is not stored until you start a job there. It does not collect your browsing history. It does not read passwords or card fields.</p>
<h2>What leaves your device</h2><ul class="plain"><li><b>A model on your computer:</b> nothing goes to an AI company.</li><li><b>An online AI service that you set up:</b> your message goes straight to that company, with your key. When you ask about a page, the parts needed for the job go too. Tykdo asks you once for each service before that. Its own privacy rules apply. Groq, OpenRouter, Google and the others are chosen by you.</li><li><b>The website you work on:</b> gets what is filled in and sent, as if you had typed it.</li><li><b>This website:</b> once a day the extension reads the latest version number here, to tell you about updates. Your chats, details and pages are not sent. As with any visit, the company that hosts the website sees the IP address, and also the address Chrome gave the extension. You can switch this off in Settings.</li></ul>
<p>We do not receive your messages, details or pages. The extension contains no analytics and no advertising. We do not sell data and do not use it for credit decisions.</p>
<h2>Chrome's rules</h2><p>The use of information received from Chrome's extension interfaces follows the <a href="https://developer.chrome.com/docs/webstore/program-policies/limited-use" rel="noopener">Chrome Web Store User Data Policy</a>, including the Limited Use requirements.</p>
<h2>This website</h2><p>It sets no cookies and has no analytics. The example form works in your browser and sends nothing. The company that hosts the website may keep technical logs, such as IP address and time, to run and protect it.</p>
<h2>Your choices</h2><p>Delete single conversations or everything under Settings. Removing Tykdo from Chrome deletes all it stored. For data at an AI service, ask that company.</p>
<h2>Who is responsible</h2><p>${s.publisher || '<mark class="fillin">[Publisher name]</mark>'}${s.country && s.country !== "Everywhere" ? ", " + s.country : ""}.${s.noEmail ? " There is no contact address yet." : ` Contact: ${s.email ? `<a href="mailto:${s.email}">${s.email}</a>` : '<mark class="fillin">[Contact address]</mark>'}.`} If this page changes, the date at the top changes too.</p>`,
  );
export const terms = (s) =>
  plain(
    "Terms",
    "Valid from 23 December 2026",
    `<p>These terms are between you and ${s.publisher || '<mark class="fillin">[Publisher name]</mark>'} for the use of the Tykdo extension and this website.</p>
<h2>What you may do</h2><p>You may use Tykdo free of charge, for yourself and at work. You may not sell it or offer it as your own.</p>
<h2>What you are responsible for</h2><ul class="plain"><li>The jobs you give it, and checking results that matter before you rely on them.</li><li>Having the right to enter the data and to use the website you work on. Follow that website's rules on automated use.</li><li>Your accounts, keys and costs at AI services.</li></ul>
<h2>Do not use it to</h2><ul class="plain"><li>send spam, create false accounts, reviews or votes, or get around security or access limits;</li><li>handle other people's data without a right to do so;</li><li>make decisions about people's health, credit, work or legal position without a person checking.</li></ul>
<h2>What we promise, and what we do not</h2><p>Tykdo is an early version and is provided as it is. Models make mistakes and websites change. We do not promise that it works on every website or without interruption. Nothing here limits rights that the law gives you and that cannot be excluded.</p>
<h2>Other companies</h2><p>Chrome, Ollama, Groq, OpenRouter, Gemini, ChatGPT, Claude, Grok, Meta and WordPress are names of their owners. Tykdo works with or beside them and is not made or endorsed by them.</p>
<h2>Changes and law</h2><p>If these terms change, the date above changes. ${s.country === "Everywhere" ? "Tykdo is offered everywhere, so these terms do not choose the law of one country. The law and the consumer rights of the place where you live apply." : `The law of ${s.country || '<mark class="fillin">[Country]</mark>'} applies, together with the consumer rights of the place where you live.`}</p>`,
  );
export const changes = (md) =>
  plain(
    "What is new",
    "Versions of the Tykdo extension",
    md
      .split(/^## /m)
      .slice(1)
      .map((v) => {
        const [h, ...rest] = v.trim().split("\n");
        return `<h2>${h}</h2><ul class="plain">${rest
          .filter((l) => l.startsWith("- "))
          .map((l) => `<li>${esc(l.slice(2)).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")}</li>`)
          .join("")}</ul>`;
      })
      .join(""),
  );
export const missing = () =>
  head("This page does not exist", "The address may have a typing error, or the page has moved. These pages cover most of what people look for.", `<ul class="plain go"><li><a href="/">Home</a></li><li><a href="/install/">Install Tykdo</a></li><li><a href="/uses/fill-forms/">Fill forms</a></li><li><a href="/support/">Help</a></li></ul>`, "lost");
export const broken = () =>
  head("The website has a problem", "This page could not be loaded. The Tykdo extension on your computer is not affected. Try again in a minute.", `<p class="act"><a class="btn big" href="/">Go to the home page</a></p>`);
