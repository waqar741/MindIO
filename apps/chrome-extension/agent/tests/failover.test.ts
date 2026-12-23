import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { defaults, type Config } from "../src/shared/types";
import { ProviderError, waitFrom, type Stream } from "../src/providers/chat";
import {
  ask,
  cooldowns,
  remember,
  restUntil,
  serviceId,
  services,
  tomorrow,
  usage,
} from "../src/providers/failover";
import { catalog, providers } from "../src/providers/registry";
let local: Record<string, unknown> = {};
let granted = (_: string) => true;
beforeEach(() => {
  local = {};
  granted = () => true;
  const area = {
    get: async (k: string | null) => (k ? { [k]: local[k] } : { ...local }),
    set: async (v: object) => void Object.assign(local, structuredClone(v)),
    remove: async (k: string) => void delete local[k],
  };
  Object.assign(globalThis, {
    chrome: {
      storage: { local: area, session: area },
      permissions: {
        contains: async ({ origins }: { origins: string[] }) =>
          granted(origins[0]),
      },
    },
  });
});
const on = (provider: string, model = "m"): Config => ({
  ...defaults,
  provider,
  base: providers[provider],
  model,
  free: true,
});
const q = { system: "", prompt: "hello" };
const options = (stream: Stream) => ({
  signal: new AbortController().signal,
  timeout: 5000,
  stream,
});
const reply = { text: "ok", call: "", input: 1, output: 1 };
test("a full service rests and the next saved one answers", async () => {
  const [a, b] = [on("Groq"), on("OpenRouter")];
  await remember(a);
  await remember(b);
  const seen: string[] = [];
  let switched = "";
  const stream: Stream = async (c) => {
    seen.push(c.provider);
    if (c.provider === "Groq")
      throw new ProviderError("full", true, { status: 429, daily: true });
    return reply;
  };
  const r = await ask(a, q, {
    ...options(stream),
    onSwitch: (c) => (switched = c.provider),
  });
  assert.equal(r.config.provider, "OpenRouter");
  assert.equal(switched, "OpenRouter");
  // Next time the resting service is not tried at all.
  await ask(a, q, options(stream));
  assert.deepEqual(seen, ["Groq", "OpenRouter", "OpenRouter"]);
  assert.equal((await cooldowns())[serviceId(a)].until, tomorrow());
  assert.equal((await usage()).count[serviceId(b)], 2);
});
test("work on this computer never moves online", async () => {
  await remember(on("Groq"));
  const seen: string[] = [];
  await assert.rejects(
    ask(
      { ...defaults, backup: true },
      q,
      options(async (c) => {
        seen.push(c.provider);
        throw new ProviderError("down", false, { status: 500 });
      }),
    ),
  );
  assert.deepEqual(seen, ["Ollama"]);
  await remember(defaults);
  assert.equal((await services()).length, 1);
});
test("switching needs the setting, site access and an affordable price", async () => {
  await remember(on("OpenRouter"));
  const full: Stream = async (c) => {
    if (c.provider === "Groq")
      throw new ProviderError("full", true, { status: 429, daily: true });
    return reply;
  };
  const run = async (c: Config, more = {}) => {
    delete local.cooldowns;
    return ask(c, q, { ...options(full), ...more });
  };
  await assert.rejects(run({ ...on("Groq"), backup: false }), /full/);
  await assert.rejects(
    run(on("Groq"), { affordable: (c: Config) => c.provider === "Groq" }),
    /full/,
  );
  granted = () => false;
  await assert.rejects(run(on("Groq")), /full/);
});
test("a wrong key is reported, not hidden behind another service", async () => {
  await remember(on("OpenRouter"));
  await assert.rejects(
    ask(
      on("Groq"),
      q,
      options(async () => {
        throw new ProviderError("Access denied", false, { status: 401 });
      }),
    ),
    /Access denied/,
  );
});
test("limits are read from the headers services send", () => {
  const h = (o: Record<string, string>) => waitFrom(new Headers(o));
  assert.equal(h({ "retry-after": "12" }), 12000);
  assert.equal(
    h({
      "x-ratelimit-remaining-requests": "0",
      "x-ratelimit-reset-requests": "2m59.5s",
      "x-ratelimit-remaining-tokens": "10",
      "x-ratelimit-reset-tokens": "9h",
    }),
    179500,
  );
  assert.equal(h({}), undefined);
  const now = Date.UTC(2026, 11, 23, 10);
  const e = (o: object) =>
    restUntil(new ProviderError("", true, { status: 429, ...o }), now) - now;
  assert.equal(e({}), 60000);
  assert.equal(e({ daily: true }), 14 * 3600000);
  assert.equal(e({ daily: true, after: 7200000 }), 7200000);
});
test("every listed service has a safe address and a key page", () => {
  for (const p of catalog) {
    if (p.kind === "local" || p.kind === "other") continue;
    assert.ok(p.base.startsWith("https://"), p.name);
    assert.ok(p.keys?.startsWith("https://"), p.name);
    assert.ok(p.note, p.name);
  }
});
