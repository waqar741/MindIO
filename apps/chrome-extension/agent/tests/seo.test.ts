import { test } from "node:test";
import assert from "node:assert/strict";
import type { SeoFacts } from "../src/content/seo";
import { browserIntent } from "../src/tools/intent";
import {
  across,
  audit,
  crawlable,
  draftProblem,
  seoFields,
  seoIntent,
  modest,
  shorten,
  wantsSeoFill,
  wantsSite,
} from "../src/tools/seo";
import type { Row } from "../src/tools/form";
const good: SeoFacts = {
  url: "https://shop.example/teapots",
  status: 200,
  rendered: true,
  title: "Handmade clay teapots from Jaipur",
  titles: 1,
  description:
    "Browse clay teapots made by hand in our Jaipur workshop, in four sizes and eleven glazes.",
  descriptions: 1,
  robots: "",
  canonical: "https://shop.example/teapots/",
  canonicals: 1,
  lang: "en",
  viewport: true,
  icon: true,
  headings: [
    { level: 1, text: "Teapots" },
    { level: 2, text: "Sizes" },
  ],
  images: { total: 2, noAlt: [], noSize: 0 },
  links: { internal: [], external: 0, unnamed: 0 },
  social: { title: true, description: true, image: true },
  schema: ["Product"],
  brokenSchema: 0,
  hreflang: 0,
  words: 400,
  text: "",
  mixed: 0,
};
const what = (p: Partial<SeoFacts>) =>
  audit({ ...good, ...p })
    .map((f) => f.level + ": " + f.what)
    .join("\n");
test("a healthy page has no findings", () => assert.equal(what({}), ""));
test("each rule reports what it saw", () => {
  assert.match(what({ title: "" }), /fix: No page title/);
  assert.match(what({ title: "x".repeat(75) }), /75 characters/);
  assert.match(what({ robots: "noindex, follow" }), /noindex/);
  assert.match(what({ headings: [] }), /No main heading/);
  assert.match(
    what({
      headings: [
        { level: 1, text: "A" },
        { level: 4, text: "Deep" },
      ],
    }),
    /jump at “Deep”/,
  );
  assert.match(
    what({ canonical: "https://shop.example/other" }),
    /Canonical points to/,
  );
  assert.match(
    what({ images: { total: 3, noAlt: ["a.jpg"], noSize: 0 } }),
    /1 of 3 images have no alt text: a.jpg/,
  );
  assert.match(
    what({ raw: { title: "", words: 5, h1: 0 } }),
    /after scripts run/,
  );
  assert.match(what({ status: 404 }), /HTTP 404/);
});
test("the crawl skips commands, files and pages already read", () => {
  const urls = [
    "https://a.example/one",
    "https://a.example/one/",
    "https://a.example/two",
    "https://a.example/logout",
    "https://a.example/cart?add=3",
    "https://a.example/x?action=delete",
    "https://a.example/file.pdf",
  ];
  assert.deepEqual(crawlable(urls, new Set(["https://a.example/two"])), [
    "https://a.example/one",
  ]);
});
test("shared titles are found across pages", () => {
  const { titles } = across([
    good,
    { ...good, url: "https://shop.example/cups" },
    { ...good, url: "https://shop.example/about", title: "About" },
  ]);
  assert.deepEqual(titles, [["/teapots", "/cups"]]);
});
test("a draft may not add numbers or claims the page does not make", () => {
  const page = "We make clay teapots in Jaipur. 11 glazes. From ₹1,200.";
  const d = (title: string, description: string) =>
    draftProblem({ title, description, keyphrase: "" }, page);
  const text = "Clay teapots made in Jaipur, in 11 glazes and from ₹1200 each.";
  assert.equal(d("Clay teapots from Jaipur", text), undefined);
  assert.match(d("Clay teapots, 50% off today", text)!, /number 50/);
  assert.match(d("The best clay teapots", text)!, /best/);
  assert.match(d("x".repeat(61), text)!, /61 characters/);
});
test("requests are told apart from questions", () => {
  assert.ok(seoIntent("Check the SEO of this page"));
  assert.ok(seoIntent("do seo of page"));
  assert.ok(browserIntent("Audit SEO for the whole site"));
  assert.ok(!seoIntent("What is SEO?"));
  assert.ok(!seoIntent("Fill this form"));
  assert.ok(wantsSite("Check the SEO of the whole site"));
  assert.ok(!wantsSite("Check the SEO of this page"));
  assert.ok(wantsSeoFill("Write the SEO title and fill it in"));
  assert.ok(!wantsSeoFill("Audit SEO and fix list"));
});
test("search fields in common editors are recognised", () => {
  const row = (label: string, id: number): Row => ({
    id,
    label,
    kind: "text",
    now: "",
    value: "",
  });
  const labels = [
    "SEO title",
    "Meta description",
    "Focus keyphrase",
    "Page title",
    "Title",
    "Description",
  ];
  assert.deepEqual(
    seoFields(labels.map(row)).map((x) => x.slot),
    ["title", "description", "keyphrase", "title"],
  );
});
test("a long draft is shortened only at a natural break", () => {
  const d = (title: string, description: string) =>
    shorten({ title, description, keyphrase: "" });
  const long = "Clay teapots made by hand in our Jaipur workshop today. ";
  assert.equal(d("a", long.repeat(4)).description, long.repeat(2).trim());
  assert.equal(
    d("How to season a clay teapot at home | Jaipur Pottery Workshop", "")
      .title,
    "How to season a clay teapot at home",
  );
  assert.equal(d("word ".repeat(20), "").title, "word ".repeat(20));
});

test("praise that the page does not use is taken out, the rest stays", () => {
  const d = {
    title: "Best way to season a clay teapot",
    description: "Learn the best way to season a pot for best results.",
    keyphrase: "",
  };
  assert.deepEqual(modest(d, "Boil the pot slowly."), {
    title: "Way to season a clay teapot",
    description: "Learn the way to season a pot for results.",
    keyphrase: "",
  });
  assert.deepEqual(modest(d, "Our best tips."), d);
  // Left for the check to refuse, because the sentence would break.
  assert.match(
    modest({ ...d, title: "Which pot is best for tea" }, "").title,
    /best/,
  );
});
