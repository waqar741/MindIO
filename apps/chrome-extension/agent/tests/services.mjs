// Switching between online services in the built extension. The real addresses
// are pointed at a local stand-in, so nothing leaves this computer.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "node:https";
import { execFileSync } from "node:child_process";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
const root = await mkdtemp(join(tmpdir(), "mind-io-services-"));
const ext = join(root, "dist");
await cp(resolve("dist"), ext, { recursive: true });
const manifest = JSON.parse(await readFile(join(ext, "manifest.json"), "utf8"));
manifest.host_permissions = [
  "https://api.groq.com/*",
  "https://openrouter.ai/*",
];
await writeFile(join(ext, "manifest.json"), JSON.stringify(manifest));
const [key, cert] = [join(root, "key.pem"), join(root, "cert.pem")];
execFileSync(
  "openssl",
  `req -x509 -newkey rsa:2048 -nodes -keyout ${key} -out ${cert} -days 1 -subj /CN=localhost`.split(
    " ",
  ),
  { stdio: "ignore" },
);
const calls = [];
let groq = 200;
const server = createServer(
  { key: await readFile(key), cert: await readFile(cert) },
  async (req, res) => {
    let raw = "";
    for await (const d of req) raw += d;
    if (!req.url.endsWith("/chat/completions")) return res.end("ok");
    const host = req.headers.host;
    calls.push({
      host,
      path: req.url,
      auth: req.headers.authorization,
      body: JSON.parse(raw),
    });
    if (host === "api.groq.com" && groq !== 200) {
      res.writeHead(groq, { "content-type": "application/json" });
      return res.end(
        '{"error":{"message":"Limit reached: requests per day (RPD)"}}',
      );
    }
    res.writeHead(200, { "content-type": "text/event-stream" });
    const say = "Hello from " + host;
    res.end(
      `: comment\n\ndata: ${JSON.stringify({ choices: [{ delta: { content: say }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  },
);
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const port = server.address().port;
const context = await chromium.launchPersistentContext(join(root, "profile"), {
  channel: "chromium",
  headless: true,
  args: [
    "--disable-extensions-except=" + ext,
    "--load-extension=" + ext,
    "--disable-background-networking",
    "--no-proxy-server",
    "--ignore-certificate-errors",
    `--host-resolver-rules=MAP * 127.0.0.1:${port}`,
  ],
});
try {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 860 });
  const url = new URL("sidepanel.html", worker.url()).href;
  await panel.goto(url);
  // Save two services the way a person does.
  const add = async (name, key) => {
    await panel.goto(url);
    await panel.getByRole("button", { name: "Add context" }).click();
    await panel.getByRole("button", { name: "Settings" }).last().click();
    await panel.getByLabel("Provider", { exact: true }).selectOption(name);
    await panel.getByPlaceholder("Leave empty to keep saved key").fill(key);
    if (name === "Groq") {
      await panel.waitForTimeout(250);
      await panel.screenshot({ path: "services.png", animations: "disabled" });
    }
    await panel.getByRole("button", { name: "Save", exact: true }).click();
    await panel.getByLabel("Task", { exact: true }).waitFor();
  };
  await add("OpenRouter", "test-key-two");
  await add("Groq", "test-key-one");
  const say = async (text) => {
    await panel.goto(url);
    await panel.getByLabel("Task", { exact: true }).fill(text);
    await panel.getByText("Sending to api.groq.com").waitFor();
    await panel.getByRole("button", { name: "Run", exact: true }).click();
    await panel.getByText(/^Hello from/).waitFor();
    return panel.getByText(/^Hello from/).innerText();
  };
  assert.equal(await say("First question"), "Hello from api.groq.com");
  assert.equal(calls[0].auth, "Bearer test-key-one");
  assert.equal(calls[0].body.model, "openai/gpt-oss-120b");
  assert.equal(calls[0].path, "/openai/v1/chat/completions");
  console.log("PASS a free service works after choosing it and adding a key");
  groq = 429;
  calls.length = 0;
  assert.equal(await say("Second question"), "Hello from openrouter.ai");
  assert.deepEqual(
    calls.map((c) => [c.host, c.auth]),
    [
      ["api.groq.com", "Bearer test-key-one"],
      ["openrouter.ai", "Bearer test-key-two"],
    ],
  );
  await panel.getByText(/Answered by OpenRouter/).waitFor();
  calls.length = 0;
  assert.equal(await say("Third question"), "Hello from openrouter.ai");
  assert.deepEqual(
    calls.map((c) => c.host),
    ["openrouter.ai"],
  );
  console.log(
    "PASS a used-up service is asked once, then rests while the next one answers",
  );
  const stored = await panel.evaluate(() => chrome.storage.local.get(null));
  assert.equal(Object.values(stored.cooldowns).length, 1);
  assert.equal(
    new Date(Object.values(stored.cooldowns)[0].until).getUTCHours(),
    0,
  );
  await panel.goto(url);
  await panel.getByRole("button", { name: "Add context" }).click();
  await panel.getByRole("button", { name: "Settings" }).last().click();
  await panel.getByText("Online services", { exact: true }).click();
  await panel.getByText(/at its limit for/).waitFor();
  assert.ok(
    await panel.evaluate(() => document.body.scrollWidth <= innerWidth),
  );
  await panel.getByText(/at its limit for/).scrollIntoViewIfNeeded();
  await panel.waitForTimeout(200);
  await panel.screenshot({ path: "limits.png", animations: "disabled" });
  console.log("PASS settings show which service is resting and until when");
} finally {
  await context.close();
  server.close();
  await rm(root, { recursive: true, force: true });
}
