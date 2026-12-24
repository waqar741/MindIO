// The page beside the panel: found by itself, never used without permission.
// Site access is given through Chrome's own extensions page, as a person
// would, and every address resolves to the server below.
import { chromium } from "playwright";
import { createServer } from "node:https";
import { execFileSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
const root = await mkdtemp(join(tmpdir(), "tykdo-page-"));
execFileSync(
  "openssl",
  [
    ..."req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=localhost".split(
      " ",
    ),
    ...["-keyout", join(root, "key.pem"), "-out", join(root, "cert.pem")],
  ],
  { stdio: "ignore" },
);
const sent = [];
const server = createServer(
  {
    key: await readFile(join(root, "key.pem")),
    cert: await readFile(join(root, "cert.pem")),
  },
  async (req, res) => {
    const host = req.headers.host.split(":")[0];
    let body = "";
    for await (const part of req) body += part;
    if (host === "openrouter.ai") {
      sent.push(JSON.parse(body));
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.end(
        "data: " +
          JSON.stringify({
            choices: [
              {
                delta: { content: "The shop opens at nine." },
                finish_reason: "stop",
              },
            ],
          }) +
          "\n\ndata: [DONE]\n\n",
      );
      return;
    }
    res.setHeader("content-type", "text/html");
    res.end(
      `<title>${host}</title><h1>Welcome to ${host}</h1><p>The shop opens at nine every morning and closes at six.</p>`,
    );
  },
);
await new Promise((done) => server.listen(0, "127.0.0.1", done));
// A test cannot press Chrome's own prompt. This copy asks for every site in
// the manifest, and the extensions page then withholds or gives that access.
const path = join(root, "dist");
await cp(resolve("dist"), path, { recursive: true });
const manifest = JSON.parse(
  await readFile(join(path, "manifest.json"), "utf8"),
);
manifest.host_permissions = manifest.optional_host_permissions;
delete manifest.optional_host_permissions;
await writeFile(join(path, "manifest.json"), JSON.stringify(manifest));
const context = await chromium.launchPersistentContext(join(root, "profile"), {
  channel: "chromium",
  headless: true,
  args: [
    "--disable-extensions-except=" + path,
    "--load-extension=" + path,
    "--disable-background-networking",
    "--no-proxy-server",
    "--ignore-certificate-errors",
    `--host-resolver-rules=MAP * 127.0.0.1:${server.address().port}`,
  ],
});
const ok = (text) => console.log("PASS " + text);
try {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).host;
  const site = context.pages()[0];
  const allow = async (hostAccess) => {
    const page = await context.newPage();
    await page.goto("chrome://extensions");
    await page.evaluate(
      (x) => chrome.developerPrivate.updateExtensionConfiguration(x),
      { extensionId: id, hostAccess },
    );
    await page.close();
  };
  await allow("ON_CLICK");
  await site.goto("https://shop.example/");
  const tabId = await worker.evaluate(
    async () => (await chrome.tabs.query({ active: true }))[0].id,
  );
  await worker.evaluate(() =>
    chrome.storage.local.set({
      update: { off: true },
      settings: {
        provider: "OpenRouter",
        base: "https://openrouter.ai/api/v1",
        model: "openrouter/free",
        free: true,
        trusted: false,
      },
    }),
  );
  const panel = await context.newPage();
  const errors = [];
  panel.on("pageerror", (e) => errors.push(e.message));
  panel.setDefaultTimeout(15000);
  await panel.setViewportSize({ width: 540, height: 780 });
  await panel.goto(new URL("sidepanel.html?tab=" + tabId, worker.url()).href);
  const button = (name) => panel.getByRole("button", { name, exact: true });
  const chip = button("Attach current tab");
  const field = panel.getByLabel("Task", { exact: true });
  const ask = async (text) => {
    await site.bringToFront();
    await field.fill(text);
    await button("Run").click();
  };
  const origins = () =>
    worker.evaluate(
      async () => (await chrome.permissions.getAll()).origins ?? [],
    );

  // Nothing is allowed yet, so not even the address is known.
  await chip.getByText("Page").waitFor();
  await panel.getByRole("region", { name: "Use any page" }).waitFor();
  await panel.screenshot({ path: "page-offer.png", animations: "disabled" });
  await ask("Summarize this page");
  const access = panel.getByRole("region", { name: "Site access" });
  await access.getByText("Allow access to this tab", { exact: true }).waitFor();
  await access.getByRole("button", { name: "Only this page" }).click();
  await access.getByText(/Click the Tykdo icon in Chrome’s toolbar/).waitFor();
  assert.deepEqual(await origins(), []);
  assert.equal(sent.length, 0);
  ok(
    "without access the page is not used, and both ways to allow it are shown",
  );

  await button("Cancel attachment").click();
  await field.fill("");
  await site.goto("chrome://extensions");
  await chip.getByText("Chrome").waitFor();
  for (const press of [() => chip.click(), () => ask("Summarize this page")]) {
    await site.bringToFront();
    await press();
    await panel
      .getByRole("alert")
      .getByText("Chrome does not let any extension use this page.")
      .waitFor();
    assert.equal(await access.count(), 0);
    await button("Dismiss").click();
  }
  ok("a page that belongs to Chrome says so and never asks for access");

  // Allowed while a request waits: it goes on by itself.
  await site.goto("https://shop.example/");
  await ask("Summarize this page");
  await access.waitFor();
  await allow("ON_ALL_SITES");
  await site.bringToFront();
  const share = panel.getByRole("region", { name: "Share page text" });
  await share.getByText("Send page text to openrouter.ai?").waitFor();
  await share.getByText(/shop\.example/).waitFor();
  assert.equal(sent.length, 0);
  await panel.screenshot({ path: "page-share.png", animations: "disabled" });
  await share.getByRole("button", { name: "Cancel" }).click();
  assert.equal(await field.inputValue(), "Summarize this page");
  assert.equal(sent.length, 0);
  await button("Run").click();
  await share.getByRole("button", { name: "Allow and send" }).click();
  await panel.getByText("The shop opens at nine.", { exact: true }).waitFor();
  assert.ok(JSON.stringify(sent[0]).includes("closes at six"));
  ok("page text waits for one clear yes, then the same request goes on");

  await button("New task").click();
  await chip.getByText("shop.example").waitFor();
  await site.goto("https://news.example/today");
  await chip.getByText("news.example").waitFor();
  assert.equal(
    await panel.getByRole("region", { name: "Use any page" }).count(),
    0,
  );
  sent.length = 0;
  await ask("What is this about?");
  await panel.getByText("The shop opens at nine.", { exact: true }).waitFor();
  assert.ok(JSON.stringify(sent[0]).includes("Welcome to news.example"));
  ok("the panel follows the tab to another site and is not asked twice");

  await button("New task").click();
  sent.length = 0;
  await ask("hii");
  await panel.getByText("The shop opens at nine.", { exact: true }).waitFor();
  assert.ok(!JSON.stringify(sent[0]).includes("news.example"));
  await field.fill("Summarize this");
  assert.equal(await panel.locator(".tabchip.automatic").count(), 0);
  await field.fill("");
  ok("a plain message is sent without the page, also inside a chat");

  await button("Settings").click();
  const sections = panel.getByRole("navigation", { name: "Settings sections" });
  for (const width of [290, 370, 540, 820]) {
    await panel.setViewportSize({ width, height: 700 });
    for (const name of [
      "Services",
      "Pages",
      "Details",
      "General",
      "Data",
      "Model",
    ]) {
      await sections.getByRole("button", { name, exact: true }).click();
      const over = await panel.evaluate(() =>
        [...document.querySelectorAll("dialog *")]
          .filter(
            (e) =>
              e.getClientRects().length &&
              e.getBoundingClientRect().right > innerWidth + 1,
          )
          .map((e) => e.outerHTML.slice(0, 90)),
      );
      assert.deepEqual(over, [], name + " at " + width);
      if (width === 540 && name === "Model")
        await panel.screenshot({
          path: "settings-wide.png",
          animations: "disabled",
        });
    }
    const [nav, main] = [
      await sections.boundingBox(),
      await panel.locator("main.settings").boundingBox(),
    ];
    assert.equal(nav.x + nav.width <= main.x + 1, width >= 500);
  }
  ok("settings use the width: sections beside the fields when there is room");

  await sections.getByRole("button", { name: "Pages", exact: true }).click();
  await button("Stop sending page text to openrouter.ai").click();
  const every = panel.getByLabel("Use the page I am on, on every site");
  assert.ok(await every.isChecked());
  await panel.evaluate(() => {
    chrome.permissions.remove = async (x) => (window.removed = x);
  });
  await every.click();
  assert.deepEqual(await panel.evaluate(() => window.removed), {
    origins: ["https://*/*", "http://*/*"],
  });
  await allow("ON_CLICK");
  await panel.waitForFunction(
    async () =>
      !(await chrome.permissions.contains({ origins: ["https://*/*"] })),
  );
  assert.ok(!(await every.isChecked()));
  await panel.keyboard.press("Escape");
  await button("New task").click();
  await chip.getByText("Page").waitFor();
  assert.deepEqual(
    (await panel.evaluate(() => chrome.storage.local.get("shares"))).shares,
    [],
  );
  ok("both permissions can be taken back in Settings");
  assert.deepEqual(errors, []);
} finally {
  await context.close();
  server.close();
  await rm(root, { recursive: true, force: true });
}
