import { test } from "node:test";
import assert from "node:assert/strict";
import { Context } from "../src/tools/context";
import { fresh, defaults } from "../src/shared/types";
test("incremental snapshots retain control IDs, strip URL parameters and bound context", () => {
  const t = fresh("synthetic", defaults, 1, "https://sample.test");
  const c = new Context();
  const s = {
    url: "https://sample.test/?key=secret",
    text: "A",
    controls: [
      {
        id: 3,
        role: "link",
        label: "target",
        sensitive: false,
        link: "https://sample.test/?token=secret",
      },
    ],
    wall: false,
    visual: false,
    stamp: "one",
  };
  assert.ok(!c.prompt(t, s).includes("secret"));
  s.text += "\nB";
  const second = JSON.parse(c.prompt(t, s));
  assert.equal(second.untrustedPage.changedText, "B");
  assert.equal(second.untrustedPage.controls[0].id, 3);
  t.tabs.push(2);
  t.tab = 2;
  const next = c.prompt(t, { ...s, controls: Array(200).fill(s.controls[0]) });
  assert.ok(next.length < 14000);
  assert.equal(JSON.parse(next).untrustedOtherTabs[0].tab, 1);
});
