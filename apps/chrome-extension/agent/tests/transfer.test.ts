import test from "node:test";
import assert from "node:assert/strict";
import { transferIntent, initialText, docsEditor } from "../src/tools/transfer";
import { browserIntent } from "../src/tools/intent";
import { message } from "../src/shared/messages";
import { fresh, defaults } from "../src/shared/types";
import { transcript } from "../src/sidepanel/conversations";

test("explicit Gemini and Docs instructions bypass the planner, ordinary questions stay in chat", () => {
  for (const [command, kind] of [
    [
      "open gemini and give from detial to gemeni and answer fromthere to here",
      "gemini",
    ],
    ["Can you please ask Google Gemini to explain this?", "gemini"],
    ["Open Gemini in a new tab.", "openGemini"],
    ["write the para here in doc google", "docs"],
    ["Insert the last answer in this Google Doc", "docs"],
  ]) {
    assert.equal(transferIntent(command), kind);
    assert.ok(browserIntent(command));
  }
  for (const prompt of [
    "How do I ask Gemini a question?",
    "What is Google Docs?",
    "Write a short story about Gemini.",
    "Tell me how to open Gemini",
  ]) {
    assert.equal(transferIntent(prompt), undefined);
    assert.equal(browserIntent(prompt), false);
  }
});
test("drafts only prefill explicit text and the Docs target is scoped to editor URLs", () => {
  assert.equal(
    initialText("Ask Gemini: How is this useful?\nGive an example.", "gemini"),
    "How is this useful?\nGive an example.",
  );
  assert.equal(initialText("Write the para here in doc google", "docs"), "");
  assert.equal(initialText('Insert "Hello" in this document', "docs"), "Hello");
  assert.ok(
    docsEditor("https://docs.google.com/document/u/1/d/abc/edit?tab=t.0"),
  );
  for (const url of [
    "https://docs.google.com.evil.test/document/d/demo/edit",
    "https://docs.google.com/document/d/demo/view",
    "https://docs.google.com/forms/d/demo/edit",
  ])
    assert.ok(!docsEditor(url));
});
test("review text is bounded and never accepted as a general control message", () => {
  const m = {
    type: "approve",
    id: crypto.randomUUID(),
    approval: crypto.randomUUID(),
  };
  assert.ok(message.safeParse({ ...m, reviewedText: "ok" }).success);
  for (const reviewedText of ["   ", "x".repeat(12001), 123])
    assert.ok(!message.safeParse({ ...m, reviewedText }).success);
  assert.ok(
    !message.safeParse({ type: "resume", id: m.id, reviewedText: "ok" })
      .success,
  );
});
test("display history follows completed parent tasks without replaying loops or mutating model history", () => {
  const a = fresh("Original", defaults),
    b = fresh("Next", defaults),
    c = fresh("Now", defaults);
  a.answer = "A";
  b.answer = "B";
  a.status = b.status = "Done";
  c.parentId = b.id;
  b.parentId = a.id;
  a.parentId = c.id;
  c.turns = [{ role: "user", content: "Recent" }];
  assert.deepEqual(
    transcript(c, [a, b, c]).map((t) => t.content),
    ["Original", "A", "Next", "B", "Recent"],
  );
  assert.equal(c.turns.length, 1);
  b.status = "Waiting";
  assert.deepEqual(transcript(c, [a, b, c]), c.turns);
});
