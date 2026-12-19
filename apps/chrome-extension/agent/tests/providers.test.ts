import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/shared/types";
import { providers, baseFor, keyId } from "../src/providers/registry";
import { ProviderError, decode } from "../src/providers/chat";
import { resilient } from "../src/providers/models";
import { seal, open } from "../src/providers/vault";
test("endpoint and credential binding", () => {
  for (const [provider, base] of Object.entries(providers))
    if (base) assert.equal(baseFor({ ...defaults, provider, base }), base);
  for (const base of [
    "http://external.test/v1",
    "https://user:pass@example.com",
    "https://example.com/?key=x",
    "ftp://example.com",
  ])
    assert.throws(() => baseFor({ ...defaults, provider: "Custom", base }));
  assert.notEqual(keyId({ ...defaults, provider: "Custom" }), keyId(defaults));
});
test("vault roundtrip and endpoint binding", async () => {
  const v = await seal("dest", "test-key", "local test phrase");
  assert.equal(await open("dest", v, "local test phrase"), "test-key");
  await assert.rejects(open("other", v, "local test phrase"));
});
test("bounded tool fallback and rate limit keep same origin", async () => {
  const seen: string[] = [];
  const fn = resilient(async (c) => {
    assert.equal(c.base, defaults.base);
    seen.push(c.model);
    if (c.tools) throw new ProviderError("Unsupported request");
    if (c.model === defaults.model) throw new ProviderError("rate", true);
    return { text: "ok", call: "", input: 1, output: 1 };
  });
  await fn(
    { ...defaults, tools: true, fallback: "small" },
    "",
    { prompt: "", system: "" },
    new AbortController().signal,
    () => {},
  );
  assert.deepEqual(seen, [defaults.model, defaults.model, "small"]);
});
test("streamed tool arguments reassemble before parsing", async () => {
  const data = [
    { index: 0, function: { name: "act", arguments: '{"action":' } },
    { index: 0, function: { arguments: '"read"}' } },
  ]
    .map(
      (t) =>
        "data: " +
        JSON.stringify({ choices: [{ delta: { tool_calls: [t] } }] }) +
        "\n",
    )
    .join("");
  const r = await decode(
    new Response(data + "data: [DONE]\n").body!,
    () => {},
    0,
  );
  assert.equal(r.call, '{"action":"read"}');
  await assert.rejects(decode(new Response(data).body!, () => {}, 0));
});
