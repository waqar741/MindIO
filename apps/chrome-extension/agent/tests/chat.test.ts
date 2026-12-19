import { test } from "node:test";
import assert from "node:assert/strict";
import { decode, chat } from "../src/providers/chat";
import { defaults } from "../src/shared/types";
test("only plain chat can continue a length-limited response", async () => {
  const part =
    'data: {"choices":[{"delta":{"content":"First part"},"finish_reason":"length"}]}\n';
  const stream = () => new Response(part + "data: [DONE]\n").body!;
  const reply = await decode(stream(), () => {}, 0, true);
  assert.equal(reply.text, "First part");
  assert.equal(reply.truncated, true);
  await assert.rejects(
    decode(stream(), () => {}, 0),
    /Incomplete/,
  );
  await assert.rejects(
    decode(new Response(part).body!, () => {}, 0, true),
    /interrupted/,
  );
});
test("split SSE and token counts", async () => {
  const chunks = [
    'data: {"cho',
    'ices":[{"delta":{"content":"Hi"}}]}\r\n',
    'data: {"usage":{"prompt_tokens":8,"completion_tokens":2}}\n',
    "data: [DONE]\n",
  ];
  const s = new ReadableStream({
    start(c) {
      for (const part of chunks) c.enqueue(new TextEncoder().encode(part));
      c.close();
    },
  });
  let got = "";
  assert.deepEqual(await decode(s, (x) => (got += x), 0), {
    text: "Hi",
    call: "",
    input: 8,
    output: 2,
  });
  assert.equal(got, "Hi");
});
test("local request pins origin, refuses redirects and normalizes errors", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string, opts: RequestInit) => {
    assert.equal(url, defaults.base + "/chat/completions");
    assert.equal(opts.redirect, "error");
    return new Response("private", { status: 429 });
  });
  await assert.rejects(
    chat(
      defaults,
      "",
      { prompt: "test", system: "" },
      new AbortController().signal,
      () => {},
    ),
    /Rate limited/,
  );
  await assert.rejects(
    chat(
      { ...defaults, base: "https://invalid.example" },
      "",
      { prompt: "test", system: "" },
      new AbortController().signal,
      () => {},
    ),
    /Invalid/,
  );
});
