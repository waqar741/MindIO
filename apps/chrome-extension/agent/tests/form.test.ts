import { test } from "node:test";
import assert from "node:assert/strict";
import {
  confirms,
  allowed,
  changes,
  consent,
  fit,
  formIntent,
  isoDate,
  matchExactly,
  matchRequest,
  questions,
  quoted,
  readFacts,
  wantsSubmit,
  type Fact,
  type Row,
} from "../src/tools/form";
import type { Control, Field } from "../src/content/page";
import { Context } from "../src/tools/context";
import { fresh, defaults } from "../src/shared/types";
import { actionSchema } from "../src/tools/actions";
import { message } from "../src/shared/messages";
const row = (label: string, extra: Partial<Row> = {}): Row => ({
  id: 1,
  label,
  kind: "text",
  now: "",
  value: "",
  ...extra,
});
const facts = (o: Record<string, string>): Fact[] =>
  Object.entries(o).map(([name, value], i) => ({
    id: "d" + (i + 1),
    name,
    value,
    from: "Your message",
  }));
const control = (id: number, label: string, field?: Field): Control => ({
  id,
  label,
  role: field ? "input" : "link",
  sensitive: false,
  ...(field ? { field } : {}),
});
test("form requests are recognised and submitting needs an explicit order", () => {
  for (const x of [
    "Fill this form. Name: Asha",
    "please fill out the application with my details",
    "Complete this form using the file",
    "fill in the details",
  ])
    assert.ok(formIntent(x), x);
  for (const x of ["How do I fill a form?", "Write a form", "hello"])
    assert.ok(!formIntent(x), x);
  assert.ok(wantsSubmit("Fill this form and submit it. Name: Asha"));
  for (const x of [
    "Fill this form. Name: Asha",
    "Fill this form. Do not submit.",
    "Fill this form and don't submit",
    // A value is never an order.
    "Fill this form. Note: check it and submit",
  ])
    assert.ok(!wantsSubmit(x), x);
});
test("details are read from text, JSON and CSV without a model", () => {
  const a = readFacts(
    "Fill this form. Name: Asha Verma, City: Pune; Website: https://asha.example\n- Mobile: +91 90000 12345",
    "Your message",
  );
  assert.deepEqual(
    a.facts.map((f) => [f.name, f.value]),
    [
      ["Name", "Asha Verma"],
      ["City", "Pune"],
      ["Website", "https://asha.example"],
      ["Mobile", "+91 90000 12345"],
    ],
  );
  assert.equal(a.rest, "");
  assert.deepEqual(
    readFacts(
      '{"full_name":"Asha","home":{"city":"Pune"}}',
      "a.json",
    ).facts.map((f) => [f.name, f.value]),
    [
      ["full name", "Asha"],
      ["home city", "Pune"],
    ],
  );
  assert.deepEqual(
    readFacts('Name,Address\n"Asha","14 Dock Road, Kochi"', "a.csv").facts.map(
      (f) => f.value,
    ),
    ["Asha", "14 Dock Road, Kochi"],
  );
  const prose = readFacts("Fill this form. I am Asha and I live in Pune.", "x");
  assert.equal(prose.facts.length, 0);
  assert.match(prose.rest, /Asha and I live/);
});
test("a suggested detail must appear in the text as written", () => {
  const text = "I am Asha Verma, phone 9000012345.";
  assert.ok(quoted(text, "asha  verma"));
  assert.ok(quoted(text, "9000012345"));
  for (const x of ["Asha Sharma", "90000", "sha", "", "asha@example.com"])
    assert.ok(!quoted(text, x), x);
});
test("exact matching never crosses to another person or guesses between two values", () => {
  const f = facts({ "Full name": "Asha Verma", Mobile: "90000", City: "Pune" });
  const rows = [
    row("Name *", { id: 1 }),
    row("First name", { id: 2 }),
    row("Phone number", { id: 3 }),
    row("Emergency contact phone", { id: 4 }),
    row("Name", { id: 5, group: "Emergency contact" }),
    row("GST number", { id: 6 }),
  ];
  const { pairs, open } = matchExactly(rows, f);
  assert.deepEqual(
    pairs.map((p) => [p.row.id, p.fact.value]),
    [
      [1, "Asha Verma"],
      [2, "Asha"],
      [3, "90000"],
    ],
  );
  assert.deepEqual(
    open.map((r) => r.id),
    [4, 5, 6],
  );
  const two = facts({ Email: "a@x.example", "E-mail": "b@x.example" });
  assert.equal(matchExactly([row("Email address")], two).pairs.length, 0);
  // Three-word names are not split.
  assert.equal(
    matchExactly([row("Last name")], facts({ Name: "Ana de Souza" })).pairs
      .length,
    0,
  );
});
test("another person's fields are never offered the user's own details", () => {
  const f = facts({
    Name: "Asha",
    "Emergency contact name": "Ravi",
    "Father's name": "Dev",
  });
  const names = (r: Row) => allowed(r, f).map((x) => x.value);
  assert.deepEqual(names(row("Name", { group: "Emergency contact" })), [
    "Ravi",
  ]);
  assert.deepEqual(names(row("Father's name")), ["Dev"]);
  assert.deepEqual(names(row("Referee name")), []);
  assert.deepEqual(names(row("Candidate")), ["Asha"]);
  const q = matchRequest([row("Referee name")], f);
  assert.deepEqual(q.schema.properties.f1.enum, ["none"]);
});
test("the model can only answer with an offered fact or none", () => {
  const q = matchRequest([row("Town")], facts({ City: "Pune" }));
  assert.deepEqual(q.schema.properties.f1.enum, ["d1", "none"]);
  assert.deepEqual(q.schema.required, ["f1"]);
});
test("values fit the field or are left for the person", () => {
  assert.equal(isoDate("10 Feb 2027"), "2027-02-10");
  assert.equal(isoDate("25/12/2026"), "2026-12-25");
  assert.equal(isoDate("03/04/2026"), undefined);
  assert.equal(isoDate("2026-02-30"), undefined);
  assert.equal(fit(row("x", { type: "date" }), "03/04/2026").value, "");
  assert.equal(fit(row("x", { type: "number" }), "7 years").value, "7");
  assert.equal(
    fit(row("x", { type: "number" }), "₹12,50,000").value,
    "1250000",
  );
  assert.equal(fit(row("x", { type: "number" }), "5 to 7").value, "");
  assert.equal(
    fit(row("x", { max: 10 }), "+91 90000 12345").value,
    "9000012345",
  );
  assert.equal(fit(row("x", { max: 4 }), "Mumbai").value, "");
  assert.equal(fit(row("x", { type: "email" }), "none").value, "");
  const country = row("Country", {
    kind: "select",
    options: ["India", "Indonesia"],
  });
  assert.equal(fit(country, "india").value, "India");
  assert.match(fit(country, "Nepal").note!, /not one of/);
  assert.ok(consent(row("I agree to the terms", { kind: "checkbox" })));
});
test("radio buttons are one question and approved changes stay inside the form", () => {
  const { rows, skipped } = questions({
    url: "https://sample.test/",
    stamp: "s",
    text: "",
    wall: false,
    visual: false,
    controls: [
      control(1, "Email", {
        kind: "radio",
        set: "c",
        group: "Contact by",
        checked: true,
      }),
      control(2, "Phone", {
        kind: "radio",
        set: "c",
        group: "Contact by",
        checked: false,
      }),
      control(3, "City", { kind: "text", value: "" }),
      control(4, "Locked", { kind: "text", value: "x", locked: true }),
      { ...control(5, "Password"), role: "password", sensitive: true },
    ],
  });
  assert.deepEqual(
    rows.map((r) => [r.label, r.now, r.options]),
    [
      ["Contact by", "Email", ["Email", "Phone"]],
      ["City", "", undefined],
    ],
  );
  assert.deepEqual(skipped, ["Password"]);
  assert.deepEqual(changes(rows, [{ id: 1, value: "Phone" }]), [
    { id: 2, value: "true" },
  ]);
  assert.throws(() => changes(rows, [{ id: 5, value: "x" }]));
  assert.throws(() => changes(rows, [{ id: 1, value: "Fax" }]));
  const approve = {
    type: "approve",
    id: crypto.randomUUID(),
    approval: crypto.randomUUID(),
  };
  assert.ok(
    message.safeParse({ ...approve, fills: [{ id: 1, value: "x" }] }).success,
  );
  assert.ok(
    !message.safeParse({ ...approve, fills: [{ id: 1, value: "x", js: "" }] })
      .success,
  );
});
test("a large menu never pushes form fields out of the prompt", () => {
  const t = fresh("Fill this form", defaults, 1, "https://sample.test");
  const out = JSON.parse(
    new Context().prompt(t, {
      url: "https://sample.test/",
      stamp: "s",
      text: "",
      wall: false,
      visual: false,
      controls: [
        ...Array.from({ length: 300 }, (_, i) => ({
          ...control(i + 1, "Menu item number " + i),
          link: "https://sample.test/category/section-" + i,
        })),
        ...Array.from({ length: 20 }, (_, i) =>
          control(400 + i, "Question " + i, { kind: "text", value: "v" + i }),
        ),
      ],
    }),
  );
  const seen = out.untrustedPage.controls;
  assert.equal(seen.filter((c: Control) => c.id >= 400).length, 20);
  assert.equal(seen.find((c: Control) => c.id === 419).value, "v19");
  assert.ok(out.untrustedPage.hiddenControls > 0);
});
test("a local model can only choose actions that exist on the page", () => {
  const s = {
    url: "https://sample.test/",
    stamp: "s",
    text: "",
    wall: false,
    visual: false,
    controls: [
      { ...control(1, "Save"), role: "button" },
      control(2, "Name", { kind: "text", value: "" }),
      {
        ...control(3, "Goal", { kind: "select", value: "" }),
        options: ["Leads", "Sales"],
      },
      { ...control(4, "Password"), sensitive: true },
    ],
  };
  const offered = actionSchema(s, [1]).anyOf as any[];
  const find = (name: string) =>
    offered.filter((x) => x.properties.action.enum.includes(name));
  assert.deepEqual(find("click")[0].properties.id.enum, [1]);
  assert.deepEqual(find("type")[0].properties.id.enum, [2]);
  assert.deepEqual(find("select")[0].properties.value.enum, ["Leads", "Sales"]);
  assert.equal(find("switch").length, 0);
  assert.ok(!JSON.stringify(offered).includes("4"));
});

test("only a real confirmation counts as sent", () => {
  for (const x of [
    "Thank you, your application was received.",
    "Draft saved",
    "Saved!",
    "Campaign created",
    "Contact added successfully",
  ])
    assert.ok(confirms(x), x);
  for (const x of [
    "Your application was not submitted",
    "Your form wasn’t submitted. Try again.",
    "We could not save it. Thank you for your patience.",
    "Error: thank you page failed to load",
    "Date added",
    "Last updated",
    "No changes saved",
    "Unsaved",
    "Save",
  ])
    assert.ok(!confirms(x), x);
});
