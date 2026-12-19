// Native panel integration using a throwaway copy. Playwright cannot click
// Chrome's toolbar, so invoke the built action listener from a test-only
// extension button. All sidePanel calls go through real Chromium APIs.
import { chromium } from "playwright";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
const root = await mkdtemp(join(tmpdir(), "mind-io-panel-"));
let ctx;
try {
  const ext = join(root, "dist");
  await cp(resolve("dist"), ext, { recursive: true });
  const path = join(ext, "worker.js");
  const built = await readFile(path, "utf8");
  await writeFile(
    path,
    `
    {
      const event = chrome.action.onClicked, register = event.addListener.bind(event);
      event.addListener = (handler) => {
        register(handler);
        chrome.runtime.onMessage.addListener((message, sender) => {
          if(message === 'test-toolbar' && sender.tab) handler(sender.tab);
        });
      };
      globalThis.openedPanels = [];
      chrome.sidePanel.onOpened.addListener(info => globalThis.openedPanels.push(info));
    }
  ` + built,
  );
  await writeFile(
    join(ext, "button.html"),
    '<button>Test toolbar</button><script src="button.js"></script>',
  );
  await writeFile(
    join(ext, "button.js"),
    "document.querySelector('button').onclick = () => chrome.runtime.sendMessage('test-toolbar');",
  );
  ctx = await chromium.launchPersistentContext(join(root, "profile"), {
    channel: "chromium",
    headless: true,
    args: [
      "--disable-extensions-except=" + ext,
      "--load-extension=" + ext,
      "--disable-background-networking",
    ],
  });
  const worker =
    ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
  const a = ctx.pages()[0],
    b = await ctx.newPage();
  for (const p of [a, b])
    await p.goto(new URL("button.html", worker.url()).href);
  const id = async (page) =>
    page.evaluate(async () => (await chrome.tabs.getCurrent()).id);
  const first = await id(a),
    second = await id(b);
  const inspect = (tabId) =>
    worker.evaluate(
      async (tabId) => chrome.sidePanel.getOptions({ tabId }),
      tabId,
    );
  assert.equal((await inspect(first)).path, undefined);
  await a.bringToFront();
  await a.getByRole("button").click();
  for (
    let i = 0;
    i < 50 && !(await worker.evaluate(() => globalThis.openedPanels.length));
    i++
  )
    await new Promise((r) => setTimeout(r, 100));
  const opened = await worker.evaluate(() => globalThis.openedPanels);
  console.log("Scoped panel opened", opened, await inspect(first));
  assert.equal(opened[0]?.tabId, first);
  const panels = () =>
    worker.evaluate(async () =>
      (await chrome.runtime.getContexts({ contextTypes: ["SIDE_PANEL"] })).map(
        (c) => c.documentUrl,
      ),
    );
  for (let i = 0; i < 40 && !(await panels()).length; i++)
    await new Promise((r) => setTimeout(r, 100));
  const visible = await panels();
  console.log(
    "First native panel path",
    visible.map((u) => new URL(u).pathname + new URL(u).search),
  );
  assert.ok(visible.some((url) => url.endsWith("sidepanel.html?tab=" + first)));
  assert.equal((await inspect(first)).path, "sidepanel.html?tab=" + first);
  await b.bringToFront();
  assert.equal((await inspect(second)).path, undefined);
  assert.equal(
    await worker.evaluate(
      async () => (await chrome.sidePanel.getOptions({})).path,
    ),
    undefined,
  );
  await b.getByRole("button").click();
  for (
    let i = 0;
    i < 50 &&
    !(await worker.evaluate(
      (second) => globalThis.openedPanels.some((p) => p.tabId === second),
      second,
    ));
    i++
  )
    await new Promise((r) => setTimeout(r, 100));
  assert.equal((await inspect(second)).path, "sidepanel.html?tab=" + second);
  assert.equal((await inspect(first)).path, "sidepanel.html?tab=" + first);
  assert.ok(
    await worker.evaluate(
      (second) => globalThis.openedPanels.some((p) => p.tabId === second),
      second,
    ),
  );
  console.log(
    "PASS Chrome opened two distinct tab-specific panels and no global panel",
  );
} finally {
  await ctx?.close();
  await rm(root, { recursive: true, force: true, maxRetries: 4 });
}
