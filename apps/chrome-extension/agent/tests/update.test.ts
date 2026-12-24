import test from "node:test";
import assert from "node:assert/strict";
import { due, newer, offered } from "../src/shared/update";
test("versions are compared as numbers", () => {
  assert(newer("0.9.10", "0.9.9"));
  assert(newer("1.0", "0.9.9"));
  assert(newer("0.9.2.1", "0.9.2"));
  assert(!newer("0.9.2", "0.9.2"));
  assert(!newer("0.9", "0.9.0"));
  assert(!newer("0.8.9", "0.9.0"));
});
test("a reply that is not a version is never offered", () => {
  for (const x of ["", "9", "v2.0", "1.0 <b>", "https://x.example", "1.0\n2.0"])
    assert.equal(offered({ latest: x }, "0.9.2"), undefined);
});
test("Not now hides one version, the switch hides all", () => {
  assert.equal(offered({ latest: "0.9.3" }, "0.9.2"), "0.9.3");
  assert.equal(
    offered({ latest: "0.9.3", hidden: "0.9.3" }, "0.9.2"),
    undefined,
  );
  assert.equal(offered({ latest: "0.9.4", hidden: "0.9.3" }, "0.9.2"), "0.9.4");
  assert.equal(offered({ latest: "0.9.4", off: true }, "0.9.2"), undefined);
  assert.equal(offered({ latest: "0.9.3" }, "0.9.3"), undefined);
});
test("it looks once a day, also after the clock was wrong", () => {
  const now = 1e12;
  assert(due({}, now));
  assert(!due({ next: now + 1000 }, now));
  assert(due({ next: now }, now));
  assert(due({ next: now + 1e10 }, now));
  assert(!due({ off: true }, now));
});
