import assert from "node:assert/strict";
import { test } from "node:test";
import { browserIntent } from "../src/tools/intent";
import {
  asksOnly,
  bare,
  passages,
  readIntent,
  unseen,
  wantsRequired,
} from "../src/tools/read";
import { purposes } from "../src/tools/purposes";

test("questions about the open page are read, jobs and general questions are not", () => {
  for (const x of [
    "Read this page and list the prices, dates and names.",
    "Summarize this page in three points",
    "Please summarise the current page",
    "What does this page say about how to pay?",
    "Which fields on this form are required?",
    "Can you explain this article?",
    "List the links on this page",
    "Until when can I get a refund according to this page?",
    "Summarize",
    "Please summarise this",
    "What is this about?",
    "tl;dr",
  ])
    assert.ok(readIntent(x) && browserIntent(x), x);
  for (const x of [
    "Read this page and click Accept",
    "Do a backup of this page",
    "Find the cheapest flight on this site and book it",
    "What is the capital of France?",
    "Explain how to open a tab",
    "How do I click Blank document?",
    "Write a poem about a page",
    "Summarize these notes: buy milk",
    "Read it to my team and send the notes",
    "Explain this topic in simple terms.",
  ])
    assert.ok(!readIntent(x), x);
  // With a tab attached, a plain question tries the page first.
  assert.ok(asksOnly("How much is a place?"));
  assert.ok(!asksOnly("Open the pricing page"));
  // Inside a chat these mean the chat, so the panel must tell them apart.
  assert.ok(bare("Summarize this") && !bare("Summarize this page"));
});
test("every reading starter on the first screen reaches the reader", () => {
  const read = purposes.find((p) => p.id === "read")!;
  for (const s of read.starters) assert.ok(readIntent(s.text), s.text);
  assert.ok(wantsRequired("Which fields on this form are required?"));
});
test("a long page keeps the lines that fit the question, in order", () => {
  const filler = Array.from(
    { length: 400 },
    (_, i) => `Paragraph about pottery history, part ${"x".repeat(i % 30)}.`,
  );
  filler[210] = "A place costs ₹1,200 for each person.";
  filler[320] = "Refunds are possible until 2 January.";
  const page = "Pottery workshop\n" + filler.join("\n");
  const a = passages(page, "List the prices and dates on this page", 1500);
  assert.ok(a.text.length <= 1500);
  assert.match(a.text, /Pottery workshop[\s\S]*₹1,200[\s\S]*2 January/);
  assert.ok(a.share < 0.2);
  assert.deepEqual(passages("short", "x", 100), { text: "short", share: 1 });
  assert.ok(passages("y".repeat(5000), "x", 700).text.length <= 700);
});
test("numbers that are not on the page are pointed out", () => {
  const page = "A place costs ₹1,200. It starts on 9 January 2027 at 10:00.";
  assert.deepEqual(
    unseen("1. ₹1200 for each\n2. 9 January 2027, 10:00", page),
    [],
  );
  assert.deepEqual(unseen("It costs ₹1,300 and has 25 places", page), [
    "1,300",
    "25",
  ]);
  assert.deepEqual(unseen("Three points, 2 of them short", page), []);
});
