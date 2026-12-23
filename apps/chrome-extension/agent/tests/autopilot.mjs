// Autopilot, spreadsheet rows, SEO, service switching and automations, run
// through the built extension on synthetic pages.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
const root = await mkdtemp(join(tmpdir(), "tykdo-auto-"));
const ext = join(root, "dist");
await cp(resolve("dist"), ext, { recursive: true });
const manifest = JSON.parse(await readFile(join(ext, "manifest.json"), "utf8"));
manifest.host_permissions = ["http://127.0.0.1/*", "http://localhost/*"];
await writeFile(join(ext, "manifest.json"), JSON.stringify(manifest));
const calls = [];
let model = () => ({});
let full = () => false;
const html = (title, body, head = "") =>
  `<!doctype html><html lang="en"><head><title>${title}</title>${head}</head><body>${body}</body></html>`;
const received = [];
const pages = {
  "/steps": html(
    "Steps",
    `<h1>Join</h1><form id="f"></form><output></output><script>
const steps=[["Full name","Email"],["City","Phone"],["Notes for the team"]];let n=0;const data={};
function show(){f.innerHTML=steps[n].map(x=>'<label>'+x+(x==="Notes for the team"?'':' *')+'<input '+(x==="Notes for the team"?'':'required')+' name="'+x+'"></label>').join('')+(n===2?'<label><input type=checkbox required name=terms> I accept the terms</label>':'')+'<button>'+(n<2?'Next':'Submit')+'</button>'}
f.onsubmit=e=>{e.preventDefault();for(const i of f.querySelectorAll('input'))data[i.name]=i.type==='checkbox'?i.checked:i.value;if(n<2){n++;show()}else{f.remove();document.querySelector('output').textContent='Thank you, your application was received.';fetch('/got',{method:'POST',body:JSON.stringify(data)})}};show()</script>`,
  ),
  "/contact": html(
    "Contact",
    `<h1>Add contact</h1><form id="f" novalidate><label>Name<input name="name" required></label><label>Email<input name="email" type="text" id="e"></label><span id="err"></span>
<label id="cl">City</label><div role="combobox" aria-labelledby="cl" aria-haspopup="listbox" tabindex="0" id="city" style="width:200px;height:30px;border:1px solid">Choose</div><ul role="listbox" id="opts" hidden></ul><button>Submit</button></form><output></output><script>
const o=document.querySelector('#opts'),c=document.querySelector('#city');c.onclick=()=>{o.hidden=false;o.innerHTML=['Pune','Delhi','Kochi'].map(x=>'<li role=option tabindex=-1>'+x+'</li>').join('')};o.onclick=e=>{c.textContent=e.target.textContent;o.hidden=true;o.innerHTML=''};
f.onsubmit=e=>{e.preventDefault();const i=document.querySelector('#e');if(!i.value.includes('@')){i.setAttribute('aria-invalid','true');i.setAttribute('aria-describedby','err');err.textContent='Enter a real email';return}fetch('/got',{method:'POST',body:JSON.stringify({name:f.elements.name.value,email:i.value,city:c.textContent})}).then(()=>{document.querySelector('output').textContent='Contact added successfully';f.remove()})}</script>`,
  ),
  "/ads": html(
    "Ads",
    `<h1>Campaigns</h1><div id="app"><button id="create">New campaign</button></div><output></output><script>
app.querySelector('button').onclick=()=>{app.innerHTML='<label>Campaign name<input id="n"></label><label>Objective<select id="o"><option value="">Choose</option><option>Traffic</option><option>Leads</option></select></label><button id="s">Save draft</button> <button id="p">Publish</button>';
s.onclick=()=>{fetch('/got',{method:'POST',body:JSON.stringify({draft:n.value,objective:o.value})});document.querySelector('output').textContent='Draft saved'};
p.onclick=()=>{fetch('/got',{method:'POST',body:JSON.stringify({published:n.value})})}}</script>`,
  ),
  "/why": html(
    "Why",
    `<h1>Apply</h1><form><label>Full name<input id="n"></label><label>Why do you want to join?<textarea id="w"></textarea></label><label>What are you proud of?<textarea id="v"></textarea></label><button>Submit</button></form>`,
  ),
  "/trap": html(
    "Trap",
    `<h1>List</h1><button onclick="window.asked=1;if(confirm('Archive all 9 projects?'))window.gone=1">Tidy up</button>`,
  ),
  "/": html(
    "Home",
    `<h1>Clay teapots</h1><p>${"We make clay teapots by hand in Jaipur. ".repeat(20)}</p><img src="/pot.jpg"><a href="/about">About</a> <a href="/care">Care</a> <a href="/missing">Old page</a> <a href="/logout">Log out</a>`,
  ),
  "/about": html(
    "Home",
    `<h1>About us</h1><p>${"Our workshop has four potters who fire each pot twice. ".repeat(20)}</p><a href="/">Home</a>`,
    '<meta name="robots" content="noindex">',
  ),
  "/care": html(
    "Care for your teapot at home",
    `<h2>Care</h2><p>Rinse it.</p>`,
  ),
  "/editor": html(
    "Editor",
    `<h1>Edit post</h1><label>Title<input value="How to season a clay teapot"></label><label>Content<textarea>${"Boil the pot slowly with tea leaves before first use. Our Jaipur potters do this for 2 hours. ".repeat(6)}</textarea></label><label>SEO title<input id="st"></label><label>Meta description<textarea id="md"></textarea></label><button>Publish</button>`,
  ),
};
const visits = [];
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  let raw = "";
  for await (const d of req) raw += d;
  if (path.endsWith("/chat/completions")) {
    const body = JSON.parse(raw);
    calls.push({ path, body });
    if (full(path)) {
      res.writeHead(429, { "content-type": "application/json" });
      return res.end('{"error":{"message":"Rate limit: requests per day"}}');
    }
    res.writeHead(200, { "content-type": "text/event-stream" });
    const content = model(body.messages.at(-1).content, body);
    return res.end(
      "data: " +
        JSON.stringify({
          choices: [
            {
              delta: {
                content:
                  typeof content === "string"
                    ? content
                    : JSON.stringify(content),
              },
            },
          ],
        }) +
        "\n\ndata: [DONE]\n\n",
    );
  }
  if (path === "/got") {
    received.push(JSON.parse(raw));
    return res.end("ok");
  }
  visits.push(path);
  const page = pages[path];
  res.writeHead(page ? 200 : 404, { "content-type": "text/html" });
  res.end(page ?? html("Not found", "<h1>Not found</h1>"));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const port = server.address().port,
  base = "http://127.0.0.1:" + port;
const context = await chromium.launchPersistentContext(join(root, "profile"), {
  channel: "chromium",
  headless: true,
  args: [
    "--disable-extensions-except=" + ext,
    "--load-extension=" + ext,
    "--disable-background-networking",
  ],
});
try {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 860 });
  await panel.goto(new URL("sidepanel.html", worker.url()).href);
  const { defaults } = await import("./defaults.mjs");
  const config = {
    ...defaults,
    provider: "Custom",
    base: base + "/v1",
    model: "mock",
    speed: "Fast",
    auto: true,
    autoSave: true,
  };
  await panel.evaluate(
    (settings) => chrome.storage.local.set({ settings }),
    config,
  );
  const run = async (path, prompt, more = {}, cfg = {}) => {
    const tab = await context.newPage();
    await tab.goto(base + path);
    const id = await panel.evaluate(
      async ([url, prompt, config, more]) => {
        const tab = (await chrome.tabs.query({ url })).at(-1);
        const r = await chrome.runtime.sendMessage({
          type: "start",
          tab: tab.id,
          url: tab.url,
          prompt,
          demo: false,
          config,
          ...more,
        });
        if (r.error) throw Error(r.error);
        return r.id;
      },
      [base + path, prompt, { ...config, ...cfg }, more],
    );
    return { tab, id };
  };
  const task = (id) =>
    panel.evaluate(
      async (id) =>
        (await chrome.storage.session.get("run:" + id))["run:" + id],
      id,
    );
  const until = async (id, ...states) => {
    const end = Date.now() + 40000;
    for (;;) {
      const t = await task(id);
      if (t && states.includes(t.status)) return t;
      if (t && ["Error", "Paused", "Done", "Waiting"].includes(t.status))
        throw Error(t.status + ": " + t.note + "\n" + t.answer);
      if (Date.now() > end) throw Error("Timed out: " + JSON.stringify(t));
      await new Promise((r) => setTimeout(r, 100));
    }
  };
  const send = (m) => panel.evaluate((m) => chrome.runtime.sendMessage(m), m);

  // 1. A form over three steps, filled and sent with no questions.
  const a = await run(
    "/steps",
    "Fill this form, accept the terms and submit. Full name: Asha Verma, Email: asha@example.com, City: Pune, Phone: 9000012345",
  );
  const one = await until(a.id, "Done");
  assert.deepEqual(received.splice(0), [
    {
      "Full name": "Asha Verma",
      Email: "asha@example.com",
      City: "Pune",
      Phone: "9000012345",
      "Notes for the team": "",
      terms: true,
    },
  ]);
  assert.match(one.answer, /over 3 steps/);
  assert.match(one.answer, /your application was received/);
  console.log("PASS a three-step form is filled and sent without any question");

  // 2. Missing required details are never invented and stop the submit.
  const b = await run(
    "/steps",
    "Fill this form and submit. Full name: Asha Verma",
  );
  const two = await until(b.id, "Done");
  assert.match(two.answer, /haven’t submitted/);
  assert.match(two.answer, /Email/);
  assert.equal(received.length, 0);
  console.log("PASS a missing required detail is reported, not invented");

  // 3. One form for each CSV row, with a scripted dropdown.
  model = () => ({});
  const csv =
    "Name,Email,City\nAsha,asha@example.com,Pune\nRavi,not-an-email,Delhi\nAsha,asha@example.com,Pune\nMeera,meera@example.com,Kochi\n";
  const c = await run("/contact", "Fill this form for every row and submit", {
    attachment: { name: "people.csv", text: csv },
  });
  const three = await until(c.id, "Done");
  assert.deepEqual(received.splice(0), [
    { name: "Asha", email: "asha@example.com", city: "Pune" },
    { name: "Meera", email: "meera@example.com", city: "Kochi" },
  ]);
  assert.match(three.answer, /\*\*2 of 4\*\*/);
  assert.match(
    three.answer,
    /Row 2, Ravi, not-an-email: Not accepted.*real email/,
  );
  assert.match(three.answer, /Row 3.*same as row 1/);
  console.log(
    "PASS CSV rows: two sent, one refusal and one duplicate reported",
  );

  // 4. A general task. Publishing asks even with every option on.
  const plan = (prompt) => {
    const { untrustedPage: p } = JSON.parse(prompt);
    const at = (label) => p.controls.find((x) => x.label === label);
    if (at("New campaign"))
      return { action: "click", id: at("New campaign").id };
    if (at("Campaign name").empty)
      return {
        action: "type",
        id: at("Campaign name").id,
        value: "Diwali sale",
      };
    if (at("Objective").empty)
      return { action: "select", id: at("Objective").id, value: "Leads" };
    if (!/Draft saved/.test(p.text + p.changedText))
      return { action: "click", id: at("Save draft").id };
    return { action: "click", id: at("Publish").id };
  };
  model = plan;
  const d = await run(
    "/ads",
    "Create a campaign named Diwali sale with objective Leads, save it and publish it",
  );
  const four = await until(d.id, "Waiting");
  assert.match(four.note, /Publish/);
  assert.match(four.note, /makes something live/);
  assert.deepEqual(received.splice(0), [
    { draft: "Diwali sale", objective: "Leads" },
  ]);
  await send({ type: "stop", id: d.id });
  assert.equal(received.length, 0);
  console.log(
    "PASS an ad draft is saved unasked, publishing waits for a person",
  );
  // Without permission to save, the save itself asks.
  const d2 = await run(
    "/ads",
    "Create a campaign named Diwali sale with objective Leads and save it",
    {},
    { autoSave: false },
  );
  assert.match((await until(d2.id, "Waiting")).note, /may save or submit/);
  await send({ type: "stop", id: d2.id });
  console.log("PASS saving asks when only filling was allowed");

  // 5. A page dialog cannot freeze or trick an unattended run.
  model = (p) => ({
    action: "click",
    id: JSON.parse(p).untrustedPage.controls.find((x) => x.label === "Tidy up")
      .id,
  });
  const trap = await context.newPage();
  trap.on("dialog", () => {});
  await trap.close();
  context.on("page", (p) => p.on("dialog", () => {}));
  const e = await run("/trap", "Tidy up the list please");
  const five = await until(e.id, "Paused");
  assert.match(five.note, /Archive all 9 projects.*Cancel/);
  assert.deepEqual(await e.tab.evaluate(() => [window.asked, window.gone]), [
    1,
    undefined,
  ]);
  await send({ type: "stop", id: e.id });
  console.log("PASS a surprise confirmation is cancelled and reported");

  // 6. SEO of a small site, read only.
  visits.length = 0;
  model = () => ({
    title: "Clay teapots made by hand in Jaipur",
    description:
      "Clay teapots made by hand in our Jaipur workshop. See how each pot is made and fired.",
    keyphrase: "clay teapots",
  });
  const f = await run("/", "Check the SEO of the whole site");
  const six = await until(f.id, "Done");
  assert.match(six.answer, /Read 4 pages|Read 3 pages/);
  assert.match(six.answer, /noindex/);
  assert.match(six.answer, /same title is used on: \/, \/about/);
  assert.match(
    six.answer,
    /Broken link to \/missing \(HTTP 404\), found on \//,
  );
  assert.match(six.answer, /No main heading/);
  assert.match(six.answer, /Suggested listings/);
  assert.ok(!visits.includes("/logout"));
  console.log("PASS site check finds real problems and never opens Log out");

  // 7. SEO fields in an editor. A made-up number is refused.
  let tries = 0;
  model = () =>
    ++tries === 1
      ? {
          title: "Season a clay teapot in 45 minutes",
          description:
            "Learn how to season a clay teapot before first use, the way Jaipur potters do.",
          keyphrase: "season clay teapot",
        }
      : {
          title: "How to season a clay teapot at home",
          description:
            "Learn how to season a clay teapot before first use, the way our Jaipur potters do.",
          keyphrase: "season clay teapot",
        };
  const g = await run(
    "/editor",
    "Write the SEO title and description and fill them in",
  );
  const seven = await until(g.id, "Done");
  assert.equal(tries, 2);
  assert.equal(
    await g.tab.locator("#st").inputValue(),
    "How to season a clay teapot at home",
  );
  assert.match(await g.tab.locator("#md").inputValue(), /Jaipur potters/);
  assert.match(seven.answer, /haven’t saved or published/);
  console.log("PASS SEO fields are drafted from the page and checked");

  // Questions about the page: one look, one answer, checked numbers.
  let reads = 0;
  model = (prompt) => {
    reads++;
    assert.match(prompt, /Boil the pot|Rinse it/);
    return prompt.includes("phone")
      ? "NOT ON THIS PAGE"
      : "- Boiling takes 2 hours\n- It costs 1,900";
  };
  const r1 = await until(
    (await run("/editor", "Read this page and list the prices and times")).id,
    "Done",
  );
  assert.equal(reads, 1);
  assert.match(r1.answer, /2 hours/);
  assert.match(r1.answer, /Check this number: 1,900/);
  const r2 = await until(
    (await run("/care", "What is the phone number on this page?")).id,
    "Done",
  );
  assert.equal(r2.answer, "This page doesn’t say.");
  const r3 = await until(
    (await run("/steps", "Which fields on this form are required?")).id,
    "Done",
  );
  assert.equal(reads, 2);
  assert.match(r3.answer, /marked as required/);
  console.log(
    "PASS a page question takes one answer, odd numbers are pointed out and nothing is made up",
  );

  // 8. When one service is full, the next saved one answers.
  const second = {
    provider: "Custom",
    base: "http://localhost:" + port + "/two/v1",
    model: "backup",
    free: true,
    inputRate: 0,
    outputRate: 0,
    tools: false,
    context: 8192,
  };
  // Loopback counts as local, so call the router the way an online one would.
  await panel.evaluate(
    (services) => chrome.storage.local.set({ services }),
    [second],
  );
  full = (path) => path === "/v1/chat/completions";
  calls.length = 0;
  model = () => "Hello";
  const chat = await send({
    type: "chat",
    prompt: "Tell me about teapots",
    config,
  });
  const eight = await until(chat.id, "Error");
  assert.match(eight.note, /daily limit/);
  assert.ok(calls.every((x) => x.path === "/v1/chat/completions"));
  assert.equal(calls.length, 1);
  full = () => false;
  console.log("PASS a full local endpoint is reported once and never moves on");

  // 9. Record a job by doing it, then repeat it with new details.
  const h = await run("/ads", "Record an automation", { record: true });
  await h.tab.waitForTimeout(1500);
  await h.tab.bringToFront();
  await h.tab.click("#create");
  await h.tab.waitForTimeout(900);
  await h.tab.locator("#n").pressSequentially("First campaign");
  // Real keystrokes: scripted events are ignored on purpose.
  await h.tab.locator("#o").press("T");
  await h.tab.click("#s");
  await h.tab.waitForTimeout(600);
  await send({ type: "stop", id: h.id });
  const nine = await until(h.id, "Done");
  received.length = 0;
  assert.deepEqual(
    nine.trace.map((m) => [m.action, m.label, m.value]),
    [
      ["click", "New campaign", undefined],
      ["type", "Campaign name", "First campaign"],
      ["select", "Objective", "Traffic"],
      ["click", "Save draft", undefined],
    ],
  );
  // Save it through the panel.
  await panel.evaluate(
    (id) => chrome.storage.local.set({ lastConversation: id }),
    h.id,
  );
  const view = await context.newPage();
  await view.setViewportSize({ width: 380, height: 860 });
  await panel.evaluate(
    ([tab, id]) =>
      chrome.storage.session.set({ ["panel:" + tab]: { id, visited: [id] } }),
    [nine.tab, h.id],
  );
  await view.goto(new URL("sidepanel.html?tab=" + nine.tab, worker.url()).href);
  await view.getByRole("button", { name: "Save as automation" }).click();
  await view.getByLabel("Automation name").fill("New ad draft");
  await view.getByRole("button", { name: "Save", exact: true }).click();
  await view.getByRole("button", { name: /New ad draft/ }).waitFor();
  await view.waitForTimeout(300);
  await view.screenshot({ path: "automations.png", animations: "disabled" });
  // Give it a schedule, then check it is armed, shown and removable.
  await view.getByRole("button", { name: /New ad draft/ }).click();
  await view.getByText("Run by itself", { exact: true }).click();
  await view.getByLabel("How often").selectOption("weekdays");
  await view.getByLabel("Time", { exact: true }).fill("08:45");
  await view.getByRole("button", { name: "Save schedule" }).click();
  await view.getByText(/^Next: /).waitFor();
  assert.ok(await view.evaluate(() => document.body.scrollWidth <= innerWidth));
  await view.getByText(/^Next: /).scrollIntoViewIfNeeded();
  await view.waitForTimeout(200);
  await view.screenshot({ path: "schedule.png", animations: "disabled" });
  const timers = () =>
    panel.evaluate(async () =>
      (await chrome.alarms.getAll())
        .filter((a) => a.name.startsWith("plan:"))
        .map((a) => new Date(a.scheduledTime).toTimeString().slice(0, 5)),
    );
  assert.deepEqual(await timers(), ["08:45"]);
  await view.getByLabel("How often").selectOption("");
  await view.getByRole("button", { name: "Save schedule" }).click();
  await view.getByText("It no longer runs by itself.").waitFor();
  assert.deepEqual(await timers(), []);
  console.log("PASS an automation can be given a schedule and taken off it");
  const recipe = await panel.evaluate(
    async () =>
      Object.entries(await chrome.storage.local.get(null)).find(([k]) =>
        k.startsWith("recipe:"),
      )[1],
  );
  calls.length = 0;
  const i = await run("/ads", "Run New ad draft", {
    recipe,
    attachment: {
      name: "ads.csv",
      text: "Campaign name,Objective\nHoli offer,Leads\nEid offer,Traffic\n",
    },
  });
  const ten = await until(i.id, "Done");
  assert.deepEqual(received.splice(0), [
    { draft: "Holi offer", objective: "Leads" },
    { draft: "Eid offer", objective: "Traffic" },
  ]);
  assert.equal(calls.length, 0);
  assert.match(ten.answer, /\*\*2 of 2\*\*/);
  console.log(
    "PASS a recorded job repeats for each CSV row with no model call",
  );
  const past = await panel.evaluate(
    async ([a, b]) => chrome.storage.local.get(["past:" + a, "past:" + b]),
    [h.id, i.id],
  );
  assert.ok(!JSON.stringify(past).includes("First campaign"));
  console.log("PASS typed values from a recording stay out of saved history");

  // 10. A step that is no longer on the page stops before guessing.
  const j = await run("/trap", "Run New ad draft", {
    recipe: { ...recipe, url: base + "/trap" },
  });
  const last = await until(j.id, "Paused");
  assert.match(last.note, /can’t find “New campaign”/);
  await send({ type: "stop", id: j.id });
  console.log("PASS a changed page stops an automation instead of guessing");

  // 11. Drafts pasted from another AI go to the right question, after review.
  model = () => ({});
  const k = await run(
    "/why",
    "Fill this form. Full name: Asha Verma",
    {},
    { auto: false },
  );
  const asked = await until(k.id, "Waiting");
  await panel.evaluate(
    ([tab, id]) =>
      chrome.storage.session.set({ ["panel:" + tab]: { id, visited: [id] } }),
    [asked.tab, k.id],
  );
  await view.goto(
    new URL("sidepanel.html?tab=" + asked.tab, worker.url()).href,
  );
  await view.getByRole("button", { name: /Ask another AI for drafts/ }).click();
  const prompt = await view.getByLabel("Prompt for another AI").inputValue();
  assert.match(prompt, /1\. Why do you want to join\?/);
  assert.match(prompt, /2\. What are you proud of\?/);
  const answer = view.getByLabel("Answer from another AI");
  const useIt = view.getByRole("button", { name: "Use these answers" });
  await answer.fill("Sorry, I need more details first.");
  await useIt.click();
  await view.getByText(/No answer here fits/).waitFor();
  await answer.fill("1. I enjoy teaching children.\n2. UNKNOWN");
  await useIt.click();
  await view.getByText(/Draft from another AI/).waitFor();
  assert.equal(await k.tab.locator("#w").inputValue(), "");
  await view.getByRole("button", { name: /^Fill 2 fields$/ }).click();
  await k.tab.waitForFunction(() => w.value); // The approval has arrived.
  await until(k.id, "Done");
  assert.deepEqual(await k.tab.evaluate(() => [n.value, w.value, v.value]), [
    "Asha Verma",
    "I enjoy teaching children.",
    "",
  ]);
  console.log("PASS pasted drafts are matched, marked and filled after review");

  // The choices a person sees.
  await view.goto(new URL("sidepanel.html", worker.url()).href);
  await view.evaluate(() => window.scrollTo(0, 0));
  await view.getByLabel("Task", { exact: true }).fill("Fill this form");
  await view.getByRole("button", { name: /Autopilot, also saves/ }).click();
  await view.getByText("Press Escape").waitFor();
  assert.ok(await view.evaluate(() => document.body.scrollWidth <= innerWidth));
  await view.waitForTimeout(300);
  await view.screenshot({ path: "autopilot.png", animations: "disabled" });
  await view.getByRole("radio", { name: /Ask at each step/ }).click();
  await view.getByRole("button", { name: "Done" }).click();
  await view.getByRole("button", { name: /Asks at each step/ }).waitFor();
  assert.equal(
    await view.evaluate(
      async () => (await chrome.storage.local.get("settings")).settings.auto,
    ),
    false,
  );
  console.log("PASS the panel shows and changes how much runs unasked");
} finally {
  await context.close();
  server.close();
  await rm(root, { recursive: true, force: true });
}
