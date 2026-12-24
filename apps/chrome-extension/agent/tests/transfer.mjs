// Isolated extension instance. No requests reach Google. All site navigation
// is intercepted, with DNS disabled as a second safeguard.
import { chromium } from "playwright";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const root = await mkdtemp(join(tmpdir(), "tykdo-transfer-"));
const ext = join(root, "dist");
const calls = [];
const mock = createServer(async (req, res) => {
  let raw = "";
  for await (const data of req) raw += data;
  calls.push(JSON.parse(raw));
  res.writeHead(200, { "content-type": "text/event-stream" });
  if (calls.length === 3) {
    res.write(
      'data: {"choices":[{"delta":{"content":"Saved partial output"}}]}\n\n',
    );
    return;
  }
  res.end(
    "data: " +
      JSON.stringify({
        choices: [
          {
            delta: {
              content:
                calls.length === 1
                  ? "Synthetic chat reply."
                  : "A follow-up answer.",
            },
          },
        ],
      }) +
      "\n\ndata: [DONE]\n\n",
  );
});
const docs = "https://docs.google.com/document/d/fixture/edit";
const ask =
  "open gemini and give from detial to gemeni and answer fromthere to here";
const launch = () =>
  chromium.launchPersistentContext(join(root, "profile"), {
    channel: "chromium",
    headless: true,
    args: [
      "--disable-extensions-except=" + ext,
      "--load-extension=" + ext,
      "--disable-background-networking",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    ],
  });
let ctx, panel, base;
const button = (name) => panel.getByRole("button", { name, exact: true });
const field = () => panel.getByLabel("Task", { exact: true });
const wait = (state) =>
  panel
    .getByRole("status")
    .filter({ hasText: state })
    .waitFor({ timeout: 25000 });
const init = async (id) => {
  panel = await ctx.newPage();
  panel.setDefaultTimeout(14000);
  panel.on("pageerror", (err) => console.error("panel error", err.message));
  await panel.goto(base + "/sidepanel.html?tab=" + id);
  await panel.setViewportSize({ width: 380, height: 750 });
};
const submit = async (message) => {
  await field().fill(message);
  await button("Run").click();
};
try {
  await cp(resolve("dist"), ext, { recursive: true });
  const manifest = JSON.parse(
    await readFile(join(ext, "manifest.json"), "utf8"),
  );
  manifest.host_permissions = [
    "https://docs.google.com/*",
    "https://gemini.google.com/*",
    "http://127.0.0.1/*",
  ];
  await writeFile(join(ext, "manifest.json"), JSON.stringify(manifest));
  await new Promise((ok) => mock.listen(0, "127.0.0.1", ok));
  ctx = await launch();
  let loaded = 0;
  await ctx.route("https://**/*", async (route) => {
    if (route.request().url() === docs)
      return route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><title>Sample editor</title><h1>Fixture</h1><label>Travel dates<input type="text" value="NEVER-SHARE"></label><textarea>PRIVATE DRAFT</textarea><div role="textbox" contenteditable="true">PRIVATE VALUE</div><iframe class="docs-texteventtarget-iframe" srcdoc="<body contenteditable=true></body>"></iframe>`,
      });
    if (route.request().url() === "https://gemini.google.com/app") {
      loaded++;
      return route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><style>div,button{display:block;min-height:30px;padding:12px;margin:20px}</style><rich-textarea><div class="ql-editor" contenteditable="true" role="textbox" aria-label="Prompt"></div></rich-textarea>
        <button aria-label="Send message">Submit</button>
        <script>
        if (${loaded} === 2) {
          document.querySelector(".ql-editor").addEventListener("input", function(){this.textContent="A different draft";});
        }
        document.querySelector("button").onclick=function(){
          document.body.dataset.sent=String(Number(document.body.dataset.sent||0)+1);
          this.setAttribute("aria-label","Stop generating");
          const q=document.createElement("user-query");q.textContent=document.querySelector(".ql-editor").innerText;
          const a=document.createElement("model-response");a.innerHTML="<message-content>Partial</message-content>";
          document.body.append(q,a);
          setTimeout(()=>{a.firstChild.textContent="The synthetic answer is Tuesday.";this.setAttribute("aria-label","Send message");},450);
        };</script>`,
      });
    }
    await route.abort();
  });
  const worker =
    ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
  base = worker.url().split("/").slice(0, 3).join("/");
  const page = ctx.pages()[0];
  await page.goto(docs);
  const source = await worker.evaluate(
    async () => (await chrome.tabs.query({ active: true }))[0].id,
  );
  await worker.evaluate(
    (port) =>
      chrome.storage.local.set({
        settings: {
          provider: "Custom",
          base: "http://127.0.0.1:" + port + "/v1",
          model: "local-fixture",
          history: true,
        },
      }),
    mock.address().port,
  );
  await init(source);
  await page.bringToFront();
  await submit(ask);
  await wait("Waiting");
  assert.equal(loaded, 0);
  assert.ok(await button("Open & send").isDisabled());
  await panel.getByLabel("Gemini prompt").fill("Explain the following fields.");
  await button("+ Form labels").click();
  assert.equal(
    await panel.getByLabel("Gemini prompt").inputValue(),
    "Explain the following fields.\n\nTravel dates",
  );
  await panel.screenshot({ path: "gemini-review.png", animations: "disabled" });
  await button("Open & send").click();
  await wait("Done");
  assert.equal(loaded, 1);
  assert.equal(calls.length, 0);
  const gemini = ctx
    .pages()
    .find((p) => p.url() === "https://gemini.google.com/app");
  assert.match(
    await gemini.locator("user-query").textContent(),
    /^Explain the following fields\.\n{2,3}Travel dates$/,
  );
  assert.equal(await gemini.locator("body").getAttribute("data-sent"), "1");
  assert.equal(
    await worker.evaluate(
      async () => (await chrome.tabs.query({ active: true }))[0].id,
    ),
    source,
  );
  await panel
    .getByText("The synthetic answer is Tuesday.", { exact: true })
    .waitFor();
  await panel.screenshot({ path: "gemini-reply.png", animations: "disabled" });
  await panel.getByText("Sent to Gemini", { exact: true }).click();
  assert.equal(
    await panel.locator("details[open] p").first().textContent(),
    "Explain the following fields.\n\nTravel dates",
  );
  console.log(
    "PASS exact Gemini command, reviewed labels only, one submission, stable answer and original tab restored",
  );
  await button("Insert into Docs").click();
  await button("Run").click();
  await wait("Waiting");
  const body = page.frameLocator("iframe").locator("body");
  assert.equal(await body.innerText(), "");
  assert.equal(
    await panel.getByLabel("Document text").inputValue(),
    "The synthetic answer is Tuesday.",
  );
  await body.click();
  await panel.screenshot({ path: "docs-review.png", animations: "disabled" });
  await button("Insert once").click();
  await wait("Done");
  assert.equal(await body.innerText(), "The synthetic answer is Tuesday.");
  assert.equal(calls.length, 0);
  console.log(
    "PASS separate Docs approval and trusted insertion into focused editor frame",
  );
  await button("New task").click();
  await submit("write the para here in doc google");
  await wait("Waiting");
  assert.ok(await button("Insert once").isDisabled());
  await panel.getByLabel("Document text").fill("Not allowed in another field");
  await page.getByLabel("Travel dates").click();
  await button("Insert once").click();
  await wait("Paused");
  assert.equal(
    await page.getByLabel("Travel dates").inputValue(),
    "NEVER-SHARE",
  );
  await button("Stop").click();
  await wait("Stopped");
  console.log(
    "PASS exact Docs command asks for missing text and refuses an unrelated focused input",
  );
  await button("New task").click();
  await submit("Ask Gemini: Use this draft only.");
  await wait("Waiting");
  await button("Open & send").click();
  await wait("Error");
  await panel.getByText(/draft differs from your approval/).waitFor();
  assert.equal(loaded, 2);
  const changed = ctx
    .pages()
    .find((p) => p !== gemini && p.url() === "https://gemini.google.com/app");
  assert.equal(await changed.locator("body").getAttribute("data-sent"), null);
  assert.equal(await button("Retry").count(), 0);
  console.log(
    "PASS a modified Gemini draft is never submitted or automatically retried",
  );
  await button("New task").click();
  await submit("What is the sample word?");
  await panel.getByText("Synthetic chat reply.", { exact: true }).waitFor();
  await wait("Done");
  const retained = await panel.evaluate(
    async () =>
      Object.values(await chrome.storage.local.get(null)).filter(
        (t) => t?.status === "Done" && t?.chat,
      ).length,
  );
  assert.equal(retained, 1);
  await ctx.close();
  ctx = await launch();
  await init(776655);
  await panel.getByText("Synthetic chat reply.", { exact: true }).waitFor();
  assert.equal(await panel.locator(".approval,.tabchip:not(.idle)").count(), 0);
  await submit("Tell me more about that.");
  await panel.getByText("A follow-up answer.", { exact: true }).waitFor();
  assert.equal(calls.length, 2);
  assert.deepEqual(
    calls[1].messages.slice(1).map((m) => m.content),
    [
      "What is the sample word?",
      "Synthetic chat reply.",
      "Tell me more about that.",
    ],
  );
  console.log(
    "PASS real Chromium exit and relaunch restores saved conversation, follow-up context, no prior access or approvals",
  );
  await wait("Done");
  await submit("Keep this question even if Chrome closes.");
  await panel.getByText("Saved partial output", { exact: true }).waitFor();
  await ctx.close();
  ctx = await launch();
  await init(887766);
  await panel
    .getByText("Keep this question even if Chrome closes.", { exact: true })
    .waitFor();
  await panel.getByText("Saved partial output", { exact: true }).waitFor();
  await wait("Error");
  assert.equal(calls.length, 3);
  await panel.getByText("Synthetic chat reply.", { exact: true }).waitFor();
  await button("New task").click();
  await ctx.close();
  ctx = await launch();
  await init(998877);
  await panel.locator(".home").waitFor();
  assert.equal(
    await panel.evaluate(
      async () =>
        (await chrome.storage.local.get("lastConversation")).lastConversation,
    ),
    "",
  );
  assert.equal(calls.length, 3);
  console.log(
    "PASS interrupted response and question saved across restart, no automatic resubmission, explicit New task stays blank",
  );
  await panel.evaluate(async () => {
    const { settings } = await chrome.storage.local.get("settings");
    await chrome.storage.local.set({
      settings: { ...settings, history: false },
    });
  });
  await panel.reload();
  await submit("Ephemeral question");
  await wait("Done");
  assert.equal(
    await panel.evaluate(async () =>
      JSON.stringify(await chrome.storage.local.get(null)).includes(
        "Ephemeral question",
      ),
    ),
    false,
  );
  await ctx.close();
  ctx = await launch();
  await init(998878);
  await panel.locator(".home").waitFor();
  assert.equal(
    await panel.evaluate(async () =>
      JSON.stringify(await chrome.storage.session.get(null)).includes(
        "Ephemeral question",
      ),
    ),
    false,
  );
  console.log(
    "PASS disabling saved conversations keeps new questions out of local storage",
  );
} catch (e) {
  if (panel && !panel.isClosed())
    console.error(
      "Synthetic panel",
      (await panel.locator("body").innerText()).slice(-800),
    );
  throw e;
} finally {
  await ctx?.close();
  mock.closeAllConnections();
  mock.close();
  await rm(root, { recursive: true, force: true, maxRetries: 5 });
}
