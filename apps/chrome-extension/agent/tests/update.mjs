// The message about a new version, in the built extension. The website's reply
// is a stand-in, so nothing leaves this computer.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { resolve } from "node:path";
const path = resolve("dist");
const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  viewport: { width: 370, height: 780 },
  args: ["--disable-extensions-except=" + path, "--load-extension=" + path],
});
const ok = (name) => console.log("PASS " + name);
try {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const own = await worker.evaluate(() => chrome.runtime.getManifest().version);
  let reply = { status: 200, body: JSON.stringify({ version: "99.1.0" }) };
  const asked = [];
  await context.route("https://tykdo.vercel.app/**", (route) => {
    asked.push(route.request());
    return route.fulfill({
      ...reply,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
    });
  });
  const kept = () =>
    worker.evaluate(
      async () => (await chrome.storage.local.get("update")).update,
    );
  const tomorrow = () =>
    worker.evaluate(async () => {
      const { update } = await chrome.storage.local.get("update");
      await chrome.storage.local.set({ update: { ...update, next: 1 } });
    });
  const panel = await context.newPage();
  const errors = [];
  panel.on("pageerror", (e) => errors.push(e.message));
  await worker.evaluate(() => chrome.storage.local.set({ setup: true }));
  await panel.goto(worker.url().replace("worker.js", "sidepanel.html"));
  const card = panel.getByRole("region", { name: "New version" });
  await card.getByText("Tykdo 99.1.0 is available").waitFor();
  await card.getByText("You have " + own, { exact: false }).waitFor();
  assert.equal(asked.length, 1);
  assert.equal(asked[0].url(), "https://tykdo.vercel.app/version.json");
  assert.equal(asked[0].method(), "GET");
  assert.equal(asked[0].postData(), null);
  const headers = await asked[0].allHeaders();
  assert.equal(headers.cookie, undefined);
  assert.equal(headers.referer, undefined);
  await panel.waitForTimeout(300);
  await panel.screenshot({ path: "update.png" });
  ok("a newer version is shown, and only the version file is asked for");

  await panel.reload();
  await card.waitFor();
  assert.equal(asked.length, 1);
  ok("it looks once a day, not each time the panel opens");

  await panel.setViewportSize({ width: 300, height: 520 });
  assert(
    await panel.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const last = panel.getByRole("button", { name: /^Write something/ });
  await last.scrollIntoViewIfNeeded();
  const [a, b] = [
    await last.boundingBox(),
    await panel.locator(".dock").boundingBox(),
  ];
  assert(a.y + a.height <= b.y + 1, "the card covers the last job");
  await panel.setViewportSize({ width: 370, height: 780 });
  ok("in the smallest panel every job can still be reached");

  const [page] = await Promise.all([
    context.waitForEvent("page"),
    card.getByRole("button", { name: "Get the update" }).click(),
  ]);
  await page.waitForURL("https://tykdo.vercel.app/install/#update");
  await page.close();
  ok("Get the update opens the fixed update page");

  await panel.bringToFront();
  await card.getByRole("button", { name: "Not now" }).click();
  await card.waitFor({ state: "hidden" });
  await tomorrow();
  await panel.reload();
  await panel.waitForFunction(
    async () => (await chrome.storage.local.get("update")).update.next > 1,
  );
  assert.equal(await card.count(), 0);
  reply.body = JSON.stringify({ version: "99.2.0" });
  await tomorrow();
  await panel.reload();
  await card.getByText("Tykdo 99.2.0 is available").waitFor();
  ok("Not now hides this version, the next one is shown again");

  for (const bad of [
    { status: 200, body: JSON.stringify({ version: "<b>100.0</b>" }) },
    { status: 200, body: "not json" },
    { status: 500, body: "{}" },
  ]) {
    reply = bad;
    await tomorrow();
    await panel.reload();
    await panel.waitForFunction(
      async () => (await chrome.storage.local.get("update")).update.next > 1,
    );
    assert.equal((await kept()).latest, "99.2.0");
  }
  ok("a faulty reply changes nothing and shows no error");

  reply = { status: 200, body: JSON.stringify({ version: own }) };
  await panel.getByRole("button", { name: "Add context", exact: true }).click();
  await panel.getByRole("button", { name: "Settings", exact: true }).click();
  await panel.getByText("Version " + own, { exact: true }).click();
  await panel.getByRole("button", { name: "Check now" }).click();
  await panel.getByText("You have the latest version.").waitFor();
  await panel.getByLabel("Tell me about new versions").uncheck();
  await panel.screenshot({ path: "update-settings.png" });
  await panel.waitForFunction(
    async () => (await chrome.storage.local.get("update")).update.off,
  );
  reply.body = JSON.stringify({ version: "99.3.0" });
  await tomorrow();
  const before = asked.length;
  await panel.reload();
  await panel.getByRole("group", { name: "What do you need?" }).waitFor();
  await panel.waitForTimeout(500);
  assert.equal(asked.length, before);
  assert.equal(await card.count(), 0);
  ok("Check now works, and switched off it asks nothing");
  assert.deepEqual(errors, []);
} finally {
  await context.close();
}
