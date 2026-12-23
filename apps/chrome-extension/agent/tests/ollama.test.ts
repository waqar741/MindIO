import { test } from "node:test";
import assert from "node:assert/strict";
import { chat } from "../src/providers/chat";
import { decodeLines } from "../src/providers/ollama";
import { defaults } from "../src/shared/types";
const line = (o: object) => JSON.stringify(o) + "\n";
test("Ollama receives the context size, schema and no thinking", async (t) => {
  let sent: any;
  t.mock.method(globalThis, "fetch", async (_: string, o: RequestInit) => {
    sent = JSON.parse(String(o.body));
    return new Response(
      line({ message: { content: '{"f1":' } }) +
        line({ message: { content: '"d1"}' } }) +
        line({
          done: true,
          done_reason: "stop",
          prompt_eval_count: 9,
          eval_count: 4,
        }),
    );
  });
  const schema = { type: "object" };
  const r = await chat(
    { ...defaults, context: 16384 },
    "",
    { prompt: "p", system: "s", schema, image: "data:image/jpeg;base64,QUJD" },
    new AbortController().signal,
    () => {},
  );
  assert.deepEqual(r, { text: '{"f1":"d1"}', call: "", input: 9, output: 4 });
  assert.equal(sent.options.num_ctx, 16384);
  assert.equal(sent.think, false);
  assert.deepEqual(sent.format, schema);
  assert.deepEqual(sent.messages.at(-1).images, ["QUJD"]);
});
test("interrupted or cut-off structured replies are refused", async () => {
  const read = (s: string, plain = false) =>
    decodeLines(new Response(s).body!, () => {}, plain);
  const part = line({ message: { content: "Hi" } });
  await assert.rejects(read(part), /interrupted/);
  await assert.rejects(read(line({ error: "private path" })), /could not run/);
  const cut = part + line({ done: true, done_reason: "length" });
  await assert.rejects(read(cut), /Incomplete/);
  assert.equal((await read(cut, true)).truncated, true);
});
