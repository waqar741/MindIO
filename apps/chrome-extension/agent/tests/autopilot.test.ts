import { test } from "node:test";
import assert from "node:assert/strict";
import type { Control } from "../src/content/page";
import { autoPatterns, decide, inScope } from "../src/tools/autopilot";
import type { Action } from "../src/tools/actions";
import { defaults } from "../src/shared/types";
const auto = { ...defaults, auto: true };
const full = { ...auto, autoSave: true };
const button = (label: string, more: Partial<Control> = {}): Control => ({
  id: 1,
  role: "button",
  label,
  sensitive: false,
  clickable: true,
  ...more,
});
const click = { action: "click", id: 1 } as const;
const go = (
  a: Action,
  c?: Control,
  cfg = full,
  prompt = "Do the job",
  lang = "en",
) => decide(a, c, { lang }, cfg, prompt, true).go;
test("nothing runs unasked unless Autopilot is on", () => {
  assert.equal(go(click, button("Next"), defaults), false);
  assert.equal(go(click, button("Next")), true);
});
test("money, publishing, messages, deletion, accounts and terms always ask", () => {
  for (const label of [
    "Pay now",
    "Place order",
    "Buy",
    "Upgrade plan",
    "Add funds",
    "Edit budget",
    "Publish",
    "Publish campaign",
    "Go live",
    "Boost post",
    "Schedule",
    "Send message",
    "Post",
    "Share",
    "Reply",
    "Delete",
    "Delete 3 items",
    "Remove",
    "Move to trash",
    "Discard draft",
    "Cancel subscription",
    "Log out",
    "Sign in",
    "Change password",
    "Add user",
    "Authorize app",
    "I agree",
    "Accept all",
  ])
    assert.equal(go(click, button(label)), false, label);
});
test("ordinary steps run, saving only when it was allowed", () => {
  for (const label of ["Edit", "Open menu", "Show more", "Filters"])
    assert.equal(go(click, button(label), auto), true, label);
  for (const label of ["Save", "Submit", "Update", "Create campaign", "OK"]) {
    assert.equal(go(click, button(label), auto), false, label);
    assert.equal(go(click, button(label), full), true, label);
  }
  // A form's own submit button counts, whatever it is called.
  assert.equal(
    go(click, button("Search jobs", { submits: true }), auto),
    false,
  );
  const enter = { action: "key", id: 1, value: "Enter" } as const;
  assert.equal(go(enter, button("Name", { role: "text" }), auto), false);
  assert.equal(
    go(enter, button("Search", { role: "text", searchField: true }), auto),
    true,
  );
});
test("buttons that can’t be read are never assumed safe", () => {
  assert.equal(go(click, button("हटाएं")), false);
  assert.equal(go(click, button("Löschen"), full, "x", "de"), false);
  assert.equal(go(click, button("button")), false);
  assert.equal(go(click, button("×")), false);
  assert.equal(go(click), false);
});
test("links are checked by address, not by a long title", () => {
  const link = (label: string, href: string) =>
    go(click, button(label, { role: "a", link: "https://a.example" + href }));
  assert.equal(link("Products", "/products"), true);
  assert.equal(link("How to delete a page in five steps", "/blog/tips"), true);
  assert.equal(link("Item", "/items/4/delete"), false);
  assert.equal(link("Bye", "/account/logout?x=1"), false);
  assert.equal(link("Delete", "/x"), false);
});
test("text the person did not give is asked, unless they asked for writing", () => {
  const type = { action: "type", id: 1, value: "Blue shoes" } as const;
  const box = button("Title", { role: "text" });
  assert.equal(go(type, box, full, "Set the title to Blue shoes"), true);
  assert.equal(go(type, box, full, "Fill the title"), false);
  assert.equal(go(type, box, full, "Write a title for this product"), true);
  assert.equal(
    go(
      { action: "type", id: 1, value: "500" },
      button("Daily budget", { role: "text" }),
      full,
      "Set daily budget 500",
    ),
    false,
  );
});
test("only named https sites are in scope", () => {
  const c = { ...auto, autoSites: "shop.example, https://blog.example/path" };
  assert.ok(inScope("https://a.example/x", "https://a.example", c));
  assert.ok(inScope("https://www.shop.example/x", "https://a.example", c));
  assert.ok(!inScope("http://shop.example/", "https://a.example", c));
  assert.ok(!inScope("https://notshop.example/", "https://a.example", c));
  assert.deepEqual(autoPatterns(c), [
    "https://shop.example/*",
    "https://blog.example/*",
  ]);
  assert.deepEqual(autoPatterns({ ...c, auto: false }), []);
});
test("an address that looks like a command is asked", () => {
  const to = (url: string) => go({ action: "navigate", url });
  assert.equal(to("https://a.example/posts/4"), true);
  assert.equal(to("https://a.example/posts/4/delete"), false);
  assert.equal(to("https://a.example/admin?action=logout"), false);
});
