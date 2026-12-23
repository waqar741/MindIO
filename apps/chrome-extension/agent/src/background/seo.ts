import { seo, type SeoFacts, type SeoRequest } from "../content/seo";
import type { Task } from "../shared/types";
import { Guard } from "../tools/actions";
import { changes, parseObject, questions, ready } from "../tools/form";
import {
  audit,
  bare,
  crawlable,
  draftProblem,
  editorText,
  pageReport,
  seoFields,
  seoSchema,
  seoSystem,
  modest,
  shorten,
  siteReport,
  wantsSeoFill,
  wantsSite,
  type Draft,
} from "../tools/seo";
import { inject, observe, sleep } from "./control";
import type { Tools } from "./form";
import { owned } from "./tabs";
const PAGES = 25,
  LINKS = 60;
async function run(t: Task, req: SeoRequest) {
  await owned(t, t.tab);
  const [r] = await chrome.scripting.executeScript({
    target: { tabId: t.tab },
    func: seo,
    args: [req],
  });
  if (!r?.result || r.result.error)
    throw new Guard("The page changed during the check. Try again.");
  return r.result;
}
/** A checked draft, or the reason there is none. */
async function draft(
  source: string,
  about: string,
  { ask, signal }: Tools,
): Promise<{ draft?: Draft; why?: string }> {
  let why = "";
  for (let i = 0; i < 3; i++) {
    const reply = parseObject(
      await ask({
        system: seoSystem,
        prompt:
          about +
          "\nPage text:\n" +
          source.slice(0, 3000) +
          (why ? "\n\nYour last answer was refused. " + why : ""),
        schema: seoSchema,
        maxTokens: 300,
      }),
    ) as Partial<Draft>;
    signal.throwIfAborted();
    const d = Object.fromEntries(
      Object.entries(reply).map(([k, v]) => [
        k,
        typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "",
      ]),
    ) as Draft;
    if (i) Object.assign(d, shorten(modest(d, source)));
    why = draftProblem(d, source) ?? "";
    if (!why) return { draft: d };
  }
  return { why };
}
export async function runSeo(t: Task, tools: Tools) {
  const { signal, save, review, checkTime } = tools;
  const say = (x: string) => {
    t.note = x;
    void save(t);
  };
  const started = Date.now();
  const s = await observe(t, signal);
  if (s.wall)
    throw new Guard(
      "Login or human verification required. Complete it yourself, then resume.",
    );
  const { rows } = questions(s);
  const slots = seoFields(rows);
  if (wantsSeoFill(t.prompt) && slots.length) {
    say("Writing the search title and description…");
    const source = editorText(s, rows);
    const { draft: d, why } = await draft(
      source,
      "Write the search listing for this page.",
      tools,
    );
    if (!d)
      throw new Guard(
        "The model could not write a usable listing. " +
          why +
          " Try another model.",
      );
    const used = slots.map(({ row, slot }) => {
      row.value = row.max ? d[slot].slice(0, row.max) : d[slot];
      row.source = "Draft from the page text";
      row.draft = true;
      return row;
    });
    let picked;
    if (t.config.auto)
      // Text already written by a person is only replaced after a review.
      picked = used.filter(ready).map(({ id, value }) => ({ id, value }));
    else {
      t.form = { rows: used, skipped: [] };
      picked = await review(
        "Check these drafts. They use only text found on this page. Nothing is saved or published.",
      );
      delete t.form;
    }
    signal.throwIfAborted();
    const fills = changes(used, picked);
    const kept = used.filter((r) => !picked.some((p) => p.id === r.id));
    let good = 0;
    if (fills.length) {
      t.status = "Acting";
      say("Filling " + fills.length + " fields…");
      const r = await inject(t, "fill", s, undefined, signal, undefined, fills);
      good = (r.filled ?? []).filter((x) => x.ok).length;
      t.log.push({
        action: "type",
        label: "Filled and checked " + good + " of " + fills.length + " fields",
        ms: Date.now() - started,
        ok: good > 0,
      });
    }
    t.answer = [
      "Filled **" + good + " of " + fills.length + "** search fields.",
      used
        .filter((r) => picked.some((p) => p.id === r.id))
        .map((r) => "- " + r.label + ": " + r.value)
        .join("\n"),
      kept.length
        ? "Left as they were:\n" +
          kept
            .map((r) => "- " + r.label + (r.now ? ". Draft: " + r.value : ""))
            .join("\n")
        : "",
      "I haven’t saved or published the page.",
    ]
      .filter(Boolean)
      .join("\n\n");
    return;
  }
  say("Checking this page…");
  const first = (await run(t, { mode: "page", origin: t.origin })).pages![0];
  signal.throwIfAborted();
  const pages: SeoFacts[] = [first];
  let report: string;
  if (wantsSite(t.prompt)) {
    const { site } = await run(t, { mode: "site", origin: t.origin });
    const seen = new Set([bare(first.url)]);
    const from = new Map<string, string>();
    const found = (p: SeoFacts) => {
      for (const url of p.links.internal)
        if (!from.has(bare(url))) from.set(bare(url), p.url);
      return p.links.internal;
    };
    let queue = crawlable(found(first), seen);
    while (queue.length && pages.length < PAGES) {
      signal.throwIfAborted();
      checkTime();
      const part = queue.splice(0, Math.min(3, PAGES - pages.length));
      for (const url of part) seen.add(bare(url));
      say("Reading page " + (pages.length + 1) + " of up to " + PAGES + "…");
      const r = await run(t, { mode: "fetch", origin: t.origin, urls: part });
      for (const p of r.pages!) {
        if (p.error === "Not a web page" || /another site/.test(p.error ?? ""))
          continue;
        const same = bare(p.url);
        if (p.asked && same !== bare(p.asked) && seen.has(same)) continue;
        seen.add(same);
        pages.push(p);
        const known = new Set([...seen, ...queue.map(bare)]);
        queue.push(...crawlable(found(p), known));
      }
      await sleep(250); // Do not load a small site too quickly.
    }
    const test = queue.slice(0, LINKS);
    const broken: { url: string; status: number; from: string }[] = pages
      .slice(1)
      .filter((p) => p.status >= 400 || !p.status)
      .map((p) => ({
        url: p.asked ?? p.url,
        status: p.status,
        from: from.get(bare(p.asked ?? p.url)) ?? first.url,
      }));
    for (let i = 0; i < test.length; i += 6) {
      signal.throwIfAborted();
      checkTime();
      say(
        "Testing links, " + Math.min(i + 6, test.length) + " of " + test.length,
      );
      const r = await run(t, {
        mode: "links",
        origin: t.origin,
        urls: test.slice(i, i + 6),
      });
      for (const l of r.links!)
        if (
          !l.status ||
          l.status === 404 ||
          l.status === 410 ||
          l.status >= 500
        )
          broken.push({ ...l, from: from.get(bare(l.url)) ?? first.url });
      await sleep(150);
    }
    report = siteReport(pages, site, broken, queue.length, test.length);
  } else report = pageReport(first);
  t.log.push({
    action: "read",
    label:
      "Checked " + pages.length + (pages.length === 1 ? " page" : " pages"),
    ms: Date.now() - started,
    ok: true,
  });
  // The report stands on its own, so a model problem never loses it.
  t.answer = report;
  await save(t);
  const weak = pages
    .filter(
      (p) =>
        p.words >= 30 &&
        audit(p).some((f) =>
          /^(No page title|Title is|No meta desc|Meta desc)/.test(f.what),
        ),
    )
    .slice(0, 5);
  const ideas: string[] = [];
  for (const p of weak) {
    checkTime();
    say("Writing suggestions…");
    try {
      const { draft: d } = await draft(
        p.title +
          "\n" +
          p.headings
            .slice(0, 8)
            .map((h) => h.text)
            .join("\n") +
          "\n" +
          p.text,
        "Write a better search listing for " + new URL(p.url).pathname + ".",
        tools,
      );
      if (d)
        ideas.push(
          "**" +
            new URL(p.url).pathname.replace(/[*_`[\]<>\\]/g, "") +
            "**\n- Title: " +
            d.title +
            "\n- Description: " +
            d.description,
        );
    } catch (e) {
      signal.throwIfAborted();
      ideas.push(
        "Suggestions stopped: " +
          (e instanceof Error ? e.message : "the model did not answer"),
      );
      break;
    }
  }
  t.note = "";
  t.answer = [
    report,
    ideas.length
      ? "**Suggested listings** (drafts, check them first)\n\n" +
        ideas.join("\n\n")
      : "",
    "I only read the site. Nothing was changed.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
