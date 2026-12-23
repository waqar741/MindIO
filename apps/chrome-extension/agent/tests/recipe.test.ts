import { test } from "node:test";
import assert from "node:assert/strict";
import type { Control, Snapshot } from "../src/content/page";
import type { Move, Recipe } from "../src/shared/types";
import { compact, inputs, locate, withInputs } from "../src/tools/recipe";
import { agrees, readRows, wantsRows } from "../src/tools/form";
import { askPrompt, readAnswers } from "../src/tools/ask";
import { message } from "../src/shared/messages";
const control = (id: number, label: string, more = {}): Control => ({
  id,
  role: "button",
  label,
  sensitive: false,
  ...more,
});
const page = (controls: Control[]): Snapshot => ({
  url: "https://a.example/",
  stamp: "",
  controls,
  text: "",
  wall: false,
  visual: false,
});
test("a recording keeps the last text and names each input", () => {
  const moves: Move[] = [
    { action: "type", label: "Name *", role: "text", value: "A" },
    { action: "type", label: "Name *", role: "text", value: "Asha" },
    { action: "click", label: "Add", role: "button" },
    { action: "type", label: "Name *", role: "text", group: "Two", value: "B" },
  ];
  const out = compact(moves);
  assert.equal(out.length, 3);
  const recipe = { moves: out } as Recipe;
  assert.deepEqual(inputs(recipe), [
    { name: "Name", value: "Asha" },
    { name: "Name 2", value: "B" },
  ]);
  const next = withInputs(recipe, { name: "Ravi", "Name 2": "" });
  assert.equal(next.moves[0].value, "Ravi");
  // An empty cell never falls back to somebody else's recorded value.
  assert.equal(next.moves[2].value, "");
});
test("a step finds the same control, or nothing", () => {
  const s = page([
    control(1, "Edit"),
    control(2, "Edit"),
    control(3, "Save", { role: "a" }),
    control(4, "Pin", { sensitive: true }),
  ]);
  const at = (m: Partial<Move>) =>
    locate({ action: "click", label: "", role: "button", ...m }, s)?.id;
  assert.equal(at({ label: "Edit" }), 1);
  assert.equal(at({ label: "Edit", nth: 1 }), 2);
  assert.equal(at({ label: "Edit", nth: 5 }), undefined);
  assert.equal(at({ label: "save" }), 3);
  assert.equal(at({ label: "Pin" }), undefined);
  assert.equal(at({ label: "Remove" }), undefined);
});
test("each CSV row is read by its headings", () => {
  const rows = readRows(
    '\uFEFFName,Note\n"Verma, A","Line ""x"""\nRavi,\n',
    "a.csv",
  );
  assert.deepEqual(rows, [
    { Name: "Verma, A", Note: 'Line "x"' },
    { Name: "Ravi", Note: "" },
  ]);
  assert.deepEqual(readRows("Name\nA", "a.txt"), []);
  assert.ok(wantsRows("Fill this form for every row and submit"));
  assert.ok(!wantsRows("Fill this form"));
});
test("terms are ticked only when the person says so", () => {
  assert.ok(agrees("Fill this form, accept the terms and submit"));
  assert.ok(!agrees("Fill this form and submit"));
  assert.ok(!agrees("Fill this form but do not accept the terms"));
});
test("answers from another AI are matched by number", () => {
  const text =
    "Here you go:\n1. I like teaching.\nIt has two parts:\n1) one\n2) two\n**2.** UNKNOWN\n3: Yes";
  const a = readAnswers(text, 3);
  assert.match(a[0], /^I like teaching/);
  assert.equal(readAnswers("1. A\n2. unknown\n3. C", 3)[1], "");
  assert.deepEqual(readAnswers('{"1":"A","2":"UNKNOWN"}', 2), ["A", ""]);
  assert.deepEqual(readAnswers("Just one answer", 1), ["Just one answer"]);
  const p = askPrompt(
    [{ id: 1, label: "Why us? *", kind: "long", now: "", value: "", max: 300 }],
    [{ name: "Role", value: "Teacher" }],
  );
  assert.match(p, /1\. Why us\? At most 300 characters/);
  assert.match(p, /Role: Teacher/);
});
test("a page can only send well-formed recorded steps", () => {
  const id = crypto.randomUUID();
  const move = { action: "click", label: "Save" };
  assert.ok(message.safeParse({ type: "recorded", id, move }).success);
  assert.ok(
    !message.safeParse({
      type: "recorded",
      id,
      move: { ...move, action: "eval" },
    }).success,
  );
});
