import { test } from "node:test";
import assert from "node:assert/strict";
import { directSearch } from "../src/tools/search";
import { fresh, defaults } from "../src/shared/types";
const field = {
  id: 27,
  role: "combobox",
  label: "Search",
  sensitive: false,
  searchField: true,
};
const s = {
  stamp: "doc",
  url: "https://fixture.example",
  controls: [field],
  wall: false,
  visual: false,
  text: "",
};
test("literal search proposes reviewable typing and Enter in sequence", () => {
  const t = fresh("search who am i", defaults);
  assert.deepEqual(directSearch(t, s), {
    action: "type",
    id: 27,
    value: "who am i",
  });
  t.log.push({ action: "type", label: "test", ms: 10, ok: true });
  assert.equal(
    directSearch(t, { ...s, url: "https://other.example" })?.action,
    "blocked",
  );
  assert.deepEqual(directSearch(t, s), {
    action: "key",
    id: 27,
    value: "Enter",
  });
});
test("ambiguous, sensitive or multi-step search isn't shortened", () => {
  for (const controls of [[field, field], [{ ...field, sensitive: true }], []])
    assert.equal(
      directSearch(fresh("search notebook", defaults), { ...s, controls }),
      undefined,
    );
  assert.equal(
    directSearch(fresh("search cars and then open a listing", defaults), s),
    undefined,
  );
});
