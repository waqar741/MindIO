import { test } from "node:test";
import assert from "node:assert/strict";
import { message } from "../src/shared/messages";
import { defaults } from "../src/shared/types";
test("trusted channel still requires scoped, bounded instructions", () => {
  const m = {
    type: "start",
    prompt: "synthetic",
    url: "https://sample.test",
    tab: 12,
    demo: false,
    config: defaults,
  };
  assert.ok(message.safeParse(m).success);
  for (const config of [
    { steps: 0 },
    { steps: 101 },
    { base: "https://attacker.test" },
    { provider: "OpenAI", base: "https://api.openai.com/v1" },
    { limit: -1 },
    { model: "" },
  ])
    assert.ok(
      !message.safeParse({ ...m, config: { ...defaults, ...config } }).success,
    );
  assert.ok(
    !message.safeParse({ type: "approve", id: crypto.randomUUID() }).success,
  );
  assert.ok(!message.safeParse({ ...m, code: "alert(1)" }).success);
});
