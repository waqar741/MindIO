// Fills synthetic forms through the built extension. Uses a scripted model by
// default. Set TYKDO_MODEL to an installed Ollama tag to use a real one.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
const real = process.env.TYKDO_MODEL;
const root = await mkdtemp(join(tmpdir(), "tykdo-form-"));
const ext = join(root, "dist");
await cp(resolve("dist"), ext, { recursive: true });
const manifest = JSON.parse(await readFile(join(ext, "manifest.json"), "utf8"));
manifest.host_permissions = ["http://127.0.0.1/*"];
await writeFile(join(ext, "manifest.json"), JSON.stringify(manifest));
const bodies = [];
let respond = () => ({});
const menu = Array.from(
  { length: 200 },
  (_, i) => `<a href="/category/section-${i}">Menu item number ${i}</a>`,
).join(" ");
const page = `<!doctype html><title>Apply</title><style>.pick input{position:absolute;opacity:0}</style><nav>${menu}</nav><h1>Job application</h1>
<form onsubmit="event.preventDefault();window.sent=(window.sent||0)+1;document.querySelector('output').textContent='Received'">
<h2>About you</h2>
<label>Full name *<input id="name" required></label>
<label>Email<input id="email" type="email"></label>
<p>Contact no.<br><input id="phone" maxlength="10"></p>
<label>PIN code<input id="pin"></label>
<label>Available from<input id="date" type="date"></label>
<label>Experience in years<input id="years" type="number"></label>
<label>Country<select id="country"><option value="">Choose</option><option>India</option><option>Nepal</option></select></label>
<fieldset class="pick"><legend>Work mode</legend><label><input type="radio" name="mode" value="o">Office</label><label><input type="radio" name="mode" value="r">Remote</label></fieldset>
<label>Organisation you work for now<input id="org"></label>
<label>Notes<textarea id="notes">Typed earlier</textarea></label>
<h2>Emergency contact</h2>
<label>Name<input id="kin"></label>
<h2>Other</h2>
<label>Current salary<input id="salary"></label>
<label>Create a password<input id="pw" type="password"></label>
<label><input id="agree" type="checkbox">I agree to the terms</label>
<button>Submit application</button></form><output></output>
<script>const s=document.querySelector("#org");s.addEventListener("input",()=>document.body.dataset.org=s.value)</script>`;
const server = createServer(async (req, res) => {
  if (req.url === "/v1/chat/completions") {
    let raw = "";
    for await (const d of req) raw += d;
    const body = JSON.parse(raw);
    bodies.push(body);
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(
      "data: " +
        JSON.stringify({
          choices: [
            {
              delta: {
                content: JSON.stringify(respond(body.messages.at(-1).content)),
              },
            },
          ],
        }) +
        "\n\ndata: [DONE]\n\n",
    );
    return;
  }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(page);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = "http://127.0.0.1:" + server.address().port;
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
  panel.setDefaultTimeout(real ? 240000 : 20000);
  await panel.goto(new URL("sidepanel.html", worker.url()).href);
  await panel.evaluate(
    ([base, model]) =>
      chrome.storage.local.set({
        settings: model
          ? { model, speed: "Fast" }
          : {
              provider: "Custom",
              base: base + "/v1",
              model: "mock",
              speed: "Fast",
            },
        details: "Country: India\nWork mode: Remote",
      }),
    [base, real],
  );
  const run = async (prompt, attachment) => {
    const tab = await context.newPage();
    await tab.goto(base + "/");
    const id = await panel.evaluate(
      async ([url, prompt, attachment]) => {
        const tabs = await chrome.tabs.query({ url: url + "/*" });
        const tab = tabs.at(-1);
        const { settings } = await chrome.storage.local.get("settings");
        const r = await chrome.runtime.sendMessage({
          type: "start",
          tab: tab.id,
          url: tab.url,
          prompt,
          demo: false,
          config: { ...window.fullDefaults, ...settings },
          attachment,
        });
        if (r.error) throw Error(r.error);
        return r.id;
      },
      [base, prompt, attachment],
    );
    return { tab, id };
  };
  const task = (id) =>
    panel.evaluate(
      async (id) =>
        (await chrome.storage.session.get("run:" + id))["run:" + id],
      id,
    );
  const until = async (id, test, ms = real ? 240000 : 20000) => {
    const end = Date.now() + ms;
    for (;;) {
      const t = await task(id);
      if (t && test(t)) return t;
      if (t && ["Error", "Paused"].includes(t.status)) throw Error(t.note);
      if (Date.now() > end)
        throw Error("Timed out: " + JSON.stringify(t?.status));
      await new Promise((r) => setTimeout(r, 100));
    }
  };
  const { defaults } = await import("./defaults.mjs");
  await panel.evaluate((d) => (window.fullDefaults = d), defaults);
  respond = (prompt) => {
    const fact = (name) =>
      new RegExp("^(d\\d+): " + name + " =", "mi").exec(prompt)?.[1] ?? "none";
    return Object.fromEntries(
      [...prompt.matchAll(/^(f\d+): (.*)$/gm)].map(([, key, label]) => [
        key,
        /Organisation/.test(label)
          ? fact("Employer")
          : /Experience/.test(label)
            ? fact("Total experience")
            : /Contact no/.test(label)
              ? fact("Mobile")
              : /salary/.test(label)
                ? "₹20,00,000"
                : "none",
      ]),
    );
  };
  const details =
    "Fill this form. Full name: Asha Verma, Email: asha.verma@example.com, Mobile: +91 90000 12345, PIN code: 411001, Available from: 10 Feb 2027, Total experience: 7 years, Employer: Northwind Textiles";
  const started = Date.now();
  const a = await run(details);
  const waiting = await until(a.id, (t) => t.status === "Waiting");
  const reviewMs = Date.now() - started;
  const by = Object.fromEntries(
    waiting.form.rows.map((r) => [
      r.label + (r.group?.includes("Emergency") ? " (kin)" : ""),
      r,
    ]),
  );
  assert.equal(by["Full name *"].value, "Asha Verma");
  assert.equal(by["Contact no."].value, "9000012345");
  assert.equal(by["PIN code"].value, "411001");
  assert.equal(by["Available from"].value, "2027-02-10");
  assert.equal(by["Experience in years"].value, "7");
  assert.equal(by["Country"].value, "India");
  assert.match(by["Country"].source, /Saved details/);
  assert.equal(by["Work mode"].value, "Remote");
  assert.equal(by["Organisation you work for now"].value, "Northwind Textiles");
  for (const blank of ["Current salary", "Name (kin)", "I agree to the terms"])
    assert.equal(by[blank].value, "", blank);
  assert.deepEqual(waiting.form.skipped, ["Create a password"]);
  assert.equal(await a.tab.locator("#name").inputValue(), "");
  console.log(
    "PASS form behind a 200-link menu: every value has a source, unknown fields stay blank",
  );
  // Review through the real panel.
  await panel.evaluate(
    (id) => chrome.storage.local.set({ lastConversation: id }),
    a.id,
  );
  const tabId = waiting.tab;
  await panel.evaluate(
    ([tabId, id]) =>
      chrome.storage.session.set({ ["panel:" + tabId]: { id, visited: [id] } }),
    [tabId, a.id],
  );
  const view = await context.newPage();
  await view.setViewportSize({ width: 380, height: 860 });
  await view.goto(new URL("sidepanel.html?tab=" + tabId, worker.url()).href);
  await view.getByText("Review form").waitFor();
  assert.ok(await view.evaluate(() => document.body.scrollWidth <= innerWidth));
  // The approve button must be reachable without hunting for it.
  await view.waitForTimeout(400);
  const fill = await view
    .getByRole("button", { name: /^Fill \d+ fields$/ })
    .boundingBox();
  assert.ok(fill.y + fill.height <= 860, "Fill button is off screen");
  if (!real)
    await view.screenshot({ path: "form-review.png", animations: "disabled" });
  await view
    .getByLabel("Current salary, Other", { exact: true })
    .fill("Not disclosed");
  await view.getByRole("button", { name: /^Fill \d+ fields$/ }).click();
  const done = await until(a.id, (t) => t.status === "Done");
  const value = (s) => a.tab.locator(s).inputValue();
  assert.equal(await value("#name"), "Asha Verma");
  assert.equal(await value("#phone"), "9000012345");
  assert.equal(await value("#date"), "2027-02-10");
  assert.equal(await value("#years"), "7");
  assert.equal(await value("#country"), "India");
  assert.equal(await value("#salary"), "Not disclosed");
  assert.equal(await value("#notes"), "Typed earlier");
  assert.equal(await value("#kin"), "");
  assert.equal(await value("#pw"), "");
  assert.ok(await a.tab.locator("input[value=r]").isChecked());
  assert.ok(!(await a.tab.locator("#agree").isChecked()));
  assert.equal(
    await a.tab.evaluate(() => document.body.dataset.org),
    "Northwind Textiles",
  );
  assert.equal(await a.tab.evaluate(() => window.sent), undefined);
  assert.match(done.answer, /haven’t submitted/);
  assert.equal(done.form, undefined);
  console.log(
    "PASS one approval fills and rechecks the form, keeps earlier text and never submits",
  );
  console.log(
    "Time to review:",
    (reviewMs / 1000).toFixed(1) + "s",
    "· model calls:",
    real ? "see Ollama log" : bodies.length,
  );
  if (!real) {
    assert.equal(bodies.length, 1);
    assert.ok(bodies[0].response_format.json_schema.strict);
    // Submitting is a second, separate approval.
    respond = () => ({});
    const b = await run("Fill this form and submit it. Full name: Asha Verma");
    const first = await until(b.id, (t) => t.status === "Waiting" && t.form);
    const approve = (t, extra) =>
      panel.evaluate((m) => chrome.runtime.sendMessage(m), {
        type: "approve",
        id: b.id,
        approval: t.approval,
        ...extra,
      });
    const refused = await approve(first, {});
    assert.match(refused.error, /Review the current request/);
    await approve(first, {
      fills: [{ id: first.form.rows[0].id, value: "Asha Verma" }],
    });
    const second = await until(
      b.id,
      (t) => t.status === "Waiting" && !t.form && t.approval !== first.approval,
    );
    assert.match(second.note, /Submit application/);
    assert.equal(await b.tab.evaluate(() => window.sent), undefined);
    await b.tab.bringToFront();
    await approve(second, {});
    await until(b.id, (t) => t.status === "Done");
    assert.equal(await b.tab.evaluate(() => window.sent), 1);
    console.log("PASS submit waits for its own approval and happens once");
    // Prose: an invented detail from the model is discarded.
    respond = (p) =>
      p.startsWith("Text:")
        ? {
            details: [
              { name: "Full name", value: "Asha Verma" },
              { name: "Email", value: "asha@invented.example" },
            ],
          }
        : {};
    const c = await run("Fill this form using the file", {
      name: "about.txt",
      text: "My name is Asha Verma and I live in Pune.",
    });
    const prose = await until(c.id, (t) => t.status === "Waiting");
    assert.equal(
      prose.form.rows.find((r) => r.label === "Full name *").value,
      "Asha Verma",
    );
    assert.equal(prose.form.rows.find((r) => r.label === "Email").value, "");
    console.log("PASS a detail the model invents from prose is discarded");
  }
} finally {
  await context.close();
  server.close();
  await rm(root, { recursive: true, force: true });
}
