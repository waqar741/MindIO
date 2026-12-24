// First run in the built extension: choosing an AI, then choosing a job.
// The local model server is a stand-in on Ollama's usual address.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
const root = await mkdtemp(join(tmpdir(), "tykdo-start-"));
const ext = join(root, "dist");
await cp(resolve("dist"), ext, { recursive: true });
const manifest = JSON.parse(await readFile(join(ext, "manifest.json"), "utf8"));
manifest.host_permissions = ["http://127.0.0.1/*"];
await writeFile(join(ext, "manifest.json"), JSON.stringify(manifest));
let installed = [];
let blocked = false;
const server = createServer((req, res) => {
  res.writeHead(blocked ? 403 : 200, { "content-type": "application/json" });
  res.end(JSON.stringify({ data: installed.map((id) => ({ id })) }));
});
// A free port stands in for Ollama's own, which may be in use here.
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const { port } = server.address();
await new Promise((done) => server.close(done));
const context = await chromium.launchPersistentContext(join(root, "profile"), {
  channel: "chromium",
  headless: true,
  viewport: { width: 370, height: 780 },
  args: [
    "--disable-extensions-except=" + ext,
    "--load-extension=" + ext,
    "--host-resolver-rules=MAP 127.0.0.1:11434 127.0.0.1:" + port,
  ],
});
let passed = 0;
const ok = (name) => console.log("ok " + ++passed + " " + name);
const fits = (panel) =>
  panel.evaluate(
    () =>
      document.querySelector(".feed").scrollWidth <=
      document.querySelector(".feed").clientWidth,
  );
try {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const url = worker.url().replace("worker.js", "sidepanel.html");
  const panel = await context.newPage();
  const errors = [];
  panel.on("pageerror", (e) => errors.push(e.message));
  await panel.goto(url);
  const button = (name) => panel.getByRole("button", { name });
  await panel.getByText("Where should the thinking happen?").waitFor();
  assert(await fits(panel));
  await panel.screenshot({ path: "setup.png" });
  ok("a new installation asks where the thinking should happen");

  await button(/^On this computer/).click();
  await button("Check Ollama").click();
  await panel.getByText("Ollama is not running.").waitFor();
  await new Promise((done) => server.listen(port, "127.0.0.1", done));
  await button("Check Ollama").click();
  await panel.getByText("no model is installed yet").waitFor();
  blocked = true;
  await button("Check Ollama").click();
  await panel.getByText("does not know this extension yet").waitFor();
  blocked = false;
  installed = ["phi3:latest"];
  await button("Check Ollama").click();
  await button("phi3:latest").waitFor();
  assert(await fits(panel));
  await panel.screenshot({ path: "setup-ollama.png" });
  ok("each Ollama problem has its own next step");

  await button("Back").click();
  await button(/^With a free online service/).click();
  await button(/^Groq/).click();
  const settings = panel.getByRole("dialog");
  await settings.getByRole("button", { name: "Get a key for Groq" }).waitFor();
  await panel.keyboard.press("Escape");
  await settings.waitFor({ state: "detached" });
  assert.equal(
    (await worker.evaluate(() => chrome.storage.local.get("settings")))
      .settings,
    undefined,
  );
  ok("looking at an online service saves nothing until it is confirmed");

  await button("Back").click();
  await button(/^On this computer/).click();
  installed = ["phi3:latest", "qwen3:4b-instruct"];
  await button("Check Ollama").click();
  await panel.getByRole("group", { name: "What do you need?" }).waitFor();
  const saved = await worker.evaluate(() =>
    chrome.storage.local.get("settings"),
  );
  assert.equal(saved.settings.model, "qwen3:4b-instruct");
  assert(await fits(panel));
  await panel.screenshot({ path: "home.png" });
  ok("a working local model finishes the setup");

  const box = panel.locator("textarea").first();
  await button(/^Fill a form/).click();
  await button("Fill this form with my saved details.").click();
  assert.equal(await box.inputValue(), "Fill this form with my saved details.");
  await box.fill("");
  await button(/^Fill this form\. Full name/).click();
  await panel.waitForFunction(
    () => document.activeElement?.tagName === "TEXTAREA",
  );
  await panel.keyboard.type("Asha Rao");
  assert.match(await box.inputValue(), /Full name: Asha Rao, Email: /);
  await box.fill("");
  await button("Fill a form").click();
  await button(/^Repeat a job/).click();
  await button(/^Record a job/).click();
  await panel.getByRole("dialog").getByText("Automations").first().waitFor();
  await panel.keyboard.press("Escape");
  await button("Repeat a job").click();
  await button(/^Enter a spreadsheet/).click();
  const chooser = panel.waitForEvent("filechooser");
  await button(/^Fill this form for every row/).click();
  await chooser;
  ok("every kind of starter leads somewhere");

  await panel.reload();
  await panel.getByRole("group", { name: "What do you need?" }).waitFor();
  await panel.setViewportSize({ width: 300, height: 520 });
  assert(await fits(panel));
  await panel.screenshot({ path: "home-small.png" });
  const last = button(/^Write something/);
  await last.scrollIntoViewIfNeeded();
  const [a, b] = [
    await last.boundingBox(),
    await panel.locator(".dock").boundingBox(),
  ];
  assert(a.y + a.height <= b.y + 1, "the message box covers the last job");
  ok("the setup is not asked again and the smallest panel still fits");

  await panel.setViewportSize({ width: 370, height: 780 });
  await panel.evaluate(
    () => (document.documentElement.dataset.theme = "Light"),
  );
  await panel.waitForTimeout(400);
  await panel.screenshot({ path: "home-light.png" });
  assert.deepEqual(errors, []);
  ok("no errors were reported");
} finally {
  await context.close();
  server.close();
  await rm(root, { recursive: true, force: true });
}
