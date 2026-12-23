import { chromium } from "playwright";
import assert from "node:assert/strict";
import { resolve } from "node:path";
const path = resolve("dist");
const ctx = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  args: [
    "--disable-extensions-except=" + path,
    "--load-extension=" + path,
    "--disable-background-networking",
  ],
});
try {
  const worker =
    ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
  const info = await worker.evaluate(async () => ({
    manifest: chrome.runtime.getManifest(),
    grants: await chrome.permissions.getAll(),
    panel: await chrome.sidePanel.getPanelBehavior(),
  }));
  assert.equal(info.manifest.manifest_version, 3);
  assert.equal(info.panel.openPanelOnActionClick, false);
  assert.equal(info.manifest.side_panel, undefined);
  assert.equal(
    await worker.evaluate(() => chrome.action.onClicked.hasListeners()),
    true,
  );
  assert.equal(
    await worker.evaluate(
      async () => (await chrome.sidePanel.getOptions({})).path,
    ),
    undefined,
  );
  assert.equal(info.grants.origins.length, 0);
  const page = await ctx.newPage();
  await page.goto(new URL("sidepanel.html", worker.url()).href);
  await page.getByRole("button", { name: "Add context", exact: true }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByLabel("Provider", { exact: true })
    .selectOption({ label: "Gemini" });
  await page
    .getByText("https://generativelanguage.googleapis.com/v1beta/openai", {
      exact: true,
    })
    .waitFor();
  await page
    .getByLabel("Provider", { exact: true })
    .selectOption({ label: "Ollama" });
  assert.equal(
    await page.getByLabel("Model ID", { exact: true }).inputValue(),
    "qwen3:4b-instruct",
  );
  await page.getByRole("button", { name: "Back", exact: true }).click();
  assert.ok(
    await page.getByRole("button", { name: "Run", exact: true }).isDisabled(),
  );
  const target = ctx.pages()[0];
  await target.route("https://fixture.example/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<title>Unapproved tab</title><input aria-label=Search>",
    }),
  );
  await target.goto("https://fixture.example/search");
  await target.bringToFront();
  await page.getByLabel("Task", { exact: true }).fill("Find the search field");
  await page
    .getByRole("button", { name: "Attach current tab", exact: true })
    .click();
  await page.getByText("Allow access to this tab", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("Current site").count(), 0);
  assert.equal(
    await page.getByLabel("Task", { exact: true }).inputValue(),
    "Find the search field",
  );
  assert.ok(
    await page.getByRole("button", { name: "Run", exact: true }).isDisabled(),
  );
  assert.equal(
    (await worker.evaluate(() => chrome.permissions.getAll())).origins.length,
    0,
  );
  await page.getByRole("button", { name: "Cancel attachment" }).click();
  assert.ok(
    await page.getByRole("button", { name: "Run", exact: true }).isEnabled(),
  );
  console.log(
    "PASS no-grant web tab offers scoped site access, preserves prompt, and waits for consent",
  );
  console.log(
    "PASS unmodified release has a toolbar listener, no global panel and no initial host grants",
  );
} finally {
  await ctx.close();
}
