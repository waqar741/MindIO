import { test } from "node:test";
import assert from "node:assert/strict";
import { chatInstructions } from "../src/background/language";
import { message } from "../src/shared/messages";
import { defaults } from "../src/shared/types";
test("chat defaults to English and keeps ambiguous greetings concise", () => {
  const legacy = { ...defaults, language: undefined };
  const chat = message.parse({ type: "chat", config: legacy, prompt: "hii" });
  assert.ok(chat.type === "chat" && chat.config.language === "English");
  for (const text of [
    "hii",
    "ho how are you",
    "Hey, how are you?",
    "how r u",
  ]) {
    const result = chatInstructions("English", 2, text, false);
    assert.ok(result.greeting);
    assert.match(result.system, /Reply in English/);
    assert.doesNotMatch(result.system, /browser/);
  }
  assert.ok(!chatInstructions("English", 2, "Hi", true).greeting);
  assert.ok(
    !chatInstructions("English", 2, "Hi, translate this into German", false)
      .greeting,
  );
  assert.match(
    chatInstructions("Hindi", 2, "hey", false).system,
    /Reply in Hindi/,
  );
  assert.ok(
    !message.safeParse({
      type: "chat",
      config: { ...defaults, language: "invented instruction" },
      prompt: "Hi",
    }).success,
  );
});
