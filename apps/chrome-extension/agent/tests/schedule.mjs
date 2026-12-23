// Scheduled automations in a real background tab. This talks to Chrome directly
// because Playwright makes every tab behave as if it were in front.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createHash, generateKeyPairSync } from "node:crypto";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { defaults } from "./defaults.mjs";
const root = await mkdtemp(join(tmpdir(), "tykdo-plan-"));
const ext = join(root, "dist");
await cp(resolve("dist"), ext, { recursive: true });
const manifest = JSON.parse(await readFile(join(ext, "manifest.json"), "utf8"));
manifest.host_permissions = ["http://127.0.0.1/*"];
// A key gives the test copy the same ID in every folder and on every system.
const key = generateKeyPairSync("rsa", {
  modulusLength: 2048,
}).publicKey.export({
  type: "spki",
  format: "der",
});
manifest.key = key.toString("base64");
const extension = createHash("sha256")
  .update(key)
  .digest("hex")
  .slice(0, 32)
  .replace(/./g, (x) => String.fromCharCode(97 + parseInt(x, 16)));
await writeFile(join(ext, "manifest.json"), JSON.stringify(manifest));
const received = [];
const server = createServer(async (req, res) => {
  let raw = "";
  for await (const d of req) raw += d;
  if (req.url === "/got") {
    received.push(JSON.parse(raw));
    return res.end("ok");
  }
  res.writeHead(200, { "content-type": "text/html" });
  res.end(
    req.url === "/ads"
      ? `<!doctype html><html lang="en"><title>Ads</title><h1>Campaigns</h1><label>Campaign name<input id="n"></label><button id="s">Save draft</button><output></output><script>
const seen=document.visibilityState;s.onclick=(e)=>{fetch('/got',{method:'POST',body:JSON.stringify({name:n.value,trusted:e.isTrusted,seen})});document.querySelector('output').textContent='Draft saved'}</script></html>`
      : "<!doctype html><title>Mine</title><h1>My own tab</h1>",
  );
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = "http://127.0.0.1:" + server.address().port;
const chrome_ = spawn(
  process.env.TYKDO_CHROME ?? chromium.executablePath(),
  [
    "--headless=new",
    "--no-sandbox",
    "--no-first-run",
    "--disable-background-networking",
    "--remote-debugging-port=0",
    "--user-data-dir=" + join(root, "profile"),
    "--disable-extensions-except=" + ext,
    "--load-extension=" + ext,
    base + "/mine",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const address = await new Promise((ok, no) => {
    let out = "";
    chrome_.stderr.on("data", (d) => {
      out += d;
      const m = out.match(/ws:\/\/\S+/);
      if (m) ok(m[0]);
    });
    setTimeout(() => no(Error("Chrome did not start\n" + out)), 15000);
  });
  const socket = new WebSocket(address);
  await new Promise((ok) => (socket.onopen = ok));
  let n = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    waiting.get(m.id)?.(m);
    waiting.delete(m.id);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((ok, no) => {
      const id = ++n;
      setTimeout(() => no(Error("No answer: " + method)), 5000).unref();
      waiting.set(id, (m) =>
        m.error ? no(Error(m.error.message)) : ok(m.result),
      );
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  let sessionId;
  const run = async (f, ...args) => {
    const r = await send(
      "Runtime.evaluate",
      {
        expression: `(${f})(...${JSON.stringify(args)})`,
        awaitPromise: true,
        returnByValue: true,
      },
      sessionId,
    );
    if (r.exceptionDetails)
      throw Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  // Work from an extension page, so Chrome can stop and wake the worker as it
  // does for a person.
  for (let i = 0; !sessionId; i++) {
    await pause(250);
    try {
      const { targetId } = await send("Target.createTarget", {
        url: `chrome-extension://${extension}/sidepanel.html`,
        background: true,
      });
      const at = await send("Target.attachToTarget", {
        targetId,
        flatten: true,
      });
      sessionId = at.sessionId;
      await pause(500);
      await run(async () => (await chrome.alarms.getAll()).length);
    } catch (e) {
      sessionId = undefined;
      if (i > 5) throw e;
    }
  }
  const id = crypto.randomUUID();
  const recipe = {
    id,
    name: "New ad draft",
    url: base + "/ads",
    made: 1,
    moves: [
      {
        action: "type",
        label: "Campaign name",
        role: "text",
        value: "Diwali sale",
        input: "Campaign name",
      },
      { action: "click", label: "Save draft", role: "button" },
    ],
  };
  const due = async (save, when) => {
    await run(
      async (recipe, settings, save, when) => {
        await chrome.storage.local.set({
          settings,
          ["recipe:" + recipe.id]: recipe,
          ["plan:" + recipe.id]: {
            id: recipe.id,
            every: "day",
            at: "09:00",
            day: 1,
            save,
          },
        });
        // A worker that is just starting gives a schedule without a timer its
        // normal time. Let it finish, or it would replace the short one.
        const name = "plan:" + recipe.id;
        await chrome.alarms.create(name, { when: Date.now() + 3600000 });
        await new Promise((r) => setTimeout(r, 1000));
        await chrome.alarms.create(name, { when: Date.now() + when });
      },
      recipe,
      { ...defaults, speed: "Fast" },
      save,
      when,
    );
  };
  const state = () =>
    run(
      async (id) => ({
        plan: (await chrome.storage.local.get("plan:" + id))["plan:" + id],
        alarm: await chrome.alarms.get("plan:" + id),
        badge: await chrome.action.getBadgeText({}),
        tabs: (await chrome.tabs.query({ url: "http://*/*" })).map((t) => [
          new URL(t.url || "about:blank").pathname,
          t.active,
        ]),
        runs: Object.entries(await chrome.storage.session.get(null))
          .filter(([k]) => k.startsWith("run:"))
          .map(([, t]) => [t.status, t.note]),
      }),
      id,
    );
  const until = async (ok) => {
    let s;
    for (let i = 0; i < 120; i++) {
      s = await state();
      if (ok(s)) return s;
      await pause(150);
    }
    throw Error("Timed out: " + JSON.stringify(s));
  };
  const started = Date.now();
  await due(true, 100);
  const a = await until((s) => /^(Done|Error|Paused)/.test(s.plan.last?.state));
  assert.equal(a.plan.last.state, "Done");
  assert.deepEqual(received.splice(0), [
    { name: "Diwali sale", trusted: true, seen: "hidden" },
  ]);
  assert.deepEqual(a.tabs, [["/mine", true]]);
  assert.ok(a.alarm.scheduledTime > Date.now());
  console.log(
    "PASS a due job runs in a hidden tab, closes it and sets the next time (" +
      ((Date.now() - started) / 1000).toFixed(1) +
      "s)",
  );
  await due(true, -2 * 3600000);
  const b = await until((s) => s.plan.last);
  assert.match(b.plan.last.state, /^Missed/);
  assert.equal(received.length, 0);
  console.log("PASS a run missed by two hours is reported, not done late");
  await due(false, 100);
  const c = await until((s) => s.runs.some(([x]) => x === "Waiting"));
  assert.equal(c.badge, "!");
  assert.deepEqual(c.tabs[0], ["/mine", true]);
  assert.equal(received.length, 0);
  await due(false, 100);
  await until((s) => /still needs you/.test(s.plan.last?.state));
  assert.equal((await state()).tabs.length, 2);
  console.log(
    "PASS without leave to save it waits, and the next run is skipped",
  );
} finally {
  chrome_.kill();
  await new Promise((ok) =>
    chrome_.exitCode === null ? chrome_.once("exit", ok) : ok(),
  );
  server.close();
  await rm(root, { recursive: true, force: true, maxRetries: 5 });
}
