import assert from "node:assert/strict";
import { test } from "node:test";
import { browserIntent, clickTarget } from "../src/tools/intent";
import { directClick } from "../src/tools/click";
import { fresh, defaults } from "../src/shared/types";
const prompt = "click on the blank document for opeing new one";
const button = {
  id: 42,
  label: "Blank document",
  role: "button",
  sensitive: false,
  clickable: true,
};
const snapshot = {
  stamp: "synthetic",
  url: "https://docs.google.com/document/u/0/",
  text: "",
  visual: false,
  wall: false,
  controls: [button],
};
test("route page commands separately from questions about browser controls", () => {
  for (const text of [
    prompt,
    "please click Accept",
    "Could you click on Save?",
    "open a new blank document",
    "search who am i",
    "scroll down",
    "Summarize this page",
    "type banana in the field",
  ])
    assert.ok(browserIntent(text), text);
  for (const text of [
    "hii",
    "How do I click Blank document?",
    "Explain how to open a tab",
    "Don't click Send",
    "Write about browsers",
  ])
    assert.ok(!browserIntent(text), text);
  assert.equal(clickTarget("Click Save and then delete the file"), undefined);
});
test("single literal click is planned once and success requires observed evidence", () => {
  const t = fresh(prompt, defaults);
  assert.deepEqual(directClick(t, snapshot), { action: "click", id: 42 });
  t.log.push({
    action: "click",
    label: "click · Blank document",
    ok: true,
    ms: 1,
  });
  const same = directClick(t, snapshot);
  assert.ok(same?.action === "done" && same.value.includes("couldn’t verify"));
  const editor = directClick(t, {
    ...snapshot,
    url: "https://docs.google.com/document/d/example/edit",
  });
  assert.ok(
    editor?.action === "done" && editor.value.includes("editor opened"),
  );
});
test("missing, ambiguous and sensitive controls cannot be clicked", () => {
  for (const controls of [
    [],
    [button, { ...button, id: 52 }],
    [{ ...button, sensitive: true }],
    [{ ...button, clickable: false }],
    [{ ...button, label: "Blank document (delete)" }],
  ]) {
    assert.equal(
      directClick(fresh(prompt, defaults), { ...snapshot, controls })?.action,
      "blocked",
    );
  }
});
test("direct clicks are unavailable in chat and the local scroll demo", () => {
  assert.equal(
    directClick({ ...fresh(prompt, defaults), chat: true }, snapshot),
    undefined,
  );
  assert.equal(
    directClick({ ...fresh(prompt, defaults), demo: true }, snapshot),
    undefined,
  );
});
