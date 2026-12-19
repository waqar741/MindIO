import { test } from "node:test";
import assert from "node:assert/strict";
import { sitePattern, confirmedTab } from "../src/sidepanel/attachment";
test("a manual grant excludes path, form IDs, fragments, and search parameters", () => {
  assert.equal(sitePattern("docs.google.com"), "https://docs.google.com/*");
  assert.equal(
    sitePattern("https://docs.google.com/forms/d/fixture/edit?private=s#id"),
    "https://docs.google.com/*",
  );
  assert.equal(sitePattern("http://127.0.0.1:4173/"), "http://127.0.0.1/*");
  for (const a of [
    "",
    "https://*/*",
    "*.example.com",
    "file:///foo",
    "chrome://settings",
    "https://user:pass@example.com",
    "https://%2a/",
  ])
    assert.throws(() => sitePattern(a));
});
test("a site grant never substitutes a different tab, window or host", () => {
  const target = { id: 2, windowId: 4 } as chrome.tabs.Tab;
  const active = { ...target, url: "https://docs.google.com/forms/" };
  const grant = sitePattern("docs.google.com");
  assert.equal(confirmedTab(target, active, grant), active);
  for (const edited of [
    { windowId: 1 },
    { id: 3 },
    { url: "https://other.example" },
    { url: undefined },
    { pendingUrl: "https://new.example" },
  ])
    assert.throws(() => confirmedTab(target, { ...active, ...edited }, grant));
});
