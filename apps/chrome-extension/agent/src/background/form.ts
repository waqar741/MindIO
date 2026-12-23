import type { Control, Filled, Snapshot } from "../content/page";
import type { RowResult, Task } from "../shared/types";
import { stopFor } from "../tools/autopilot";
import { Guard } from "../tools/actions";
import { remote } from "../providers/registry";
import {
  confirms,
  agreement,
  agrees,
  allowed,
  changes,
  consent,
  extractSchema,
  extractSystem,
  fit,
  matchExactly,
  matchRequest,
  matchSystem,
  parseObject,
  place,
  questions,
  quoted,
  readFacts,
  ready,
  wantsSubmit,
  type Fact,
  type Row,
} from "../tools/form";
import { inject, observe, perform, sleep } from "./control";
import { learn, recall } from "./memory";
export type Ask = (q: {
  system: string;
  prompt: string;
  schema: object;
  maxTokens: number;
}) => Promise<string>;
export type Source = { name: string; text: string };
export type Tools = {
  signal: AbortSignal;
  ask: Ask;
  save: (t: Task) => Promise<void>;
  review: (note: string) => Promise<{ id: number; value: string }[]>;
  approve: (note: string) => Promise<void>;
  checkTime: () => void;
};
export const saved = "Saved details";
async function gather(
  sources: Source[],
  ask: Ask,
  note: (s: string) => void,
  online: boolean,
) {
  const facts: Fact[] = [];
  const add = (f: Omit<Fact, "id">) => {
    if (
      facts.length < 80 &&
      !facts.some((x) => x.name === f.name && x.value === f.value)
    )
      facts.push({ ...f, id: "d" + (facts.length + 1) });
  };
  for (const { name, text } of sources) {
    const { facts: found, rest } = readFacts(text, name);
    found.forEach(add);
    if (rest.split(/\s+/).length < 3 || (online && name === saved)) continue;
    note("Reading your details…");
    const reply = parseObject(
      await ask({
        system: extractSystem,
        prompt: "Text:\n" + rest.slice(0, 8000),
        schema: extractSchema,
        maxTokens: 1200,
      }),
    );
    if (Array.isArray(reply.details))
      for (const d of reply.details as Record<string, unknown>[])
        if (
          typeof d?.name === "string" &&
          typeof d.value === "string" &&
          quoted(rest, d.value)
        )
          add({ name: d.name.slice(0, 80), value: d.value.trim(), from: name });
  }
  return facts;
}
const wallNote =
  "Login or human verification required. Complete it yourself, then resume.";
const plain = (x: string) => x.replace(/[*_`[\]<>\\]/g, "");
const bullets = (names: string[]) =>
  names
    .slice(0, 12)
    .map((x) => "- " + plain(x))
    .join("\n") +
  (names.length > 12 ? "\n- and " + (names.length - 12) + " more" : "");
/** Opens a scripted dropdown, reads its choices and picks the matching one. */
async function choose(
  t: Task,
  row: Row,
  value: string,
  signal: AbortSignal,
): Promise<Filled> {
  const fail = (error: string) => ({ id: row.id, ok: false, now: "", error });
  try {
    let s = await observe(t, signal);
    const known = new Set(
      s.controls.filter((c) => c.role === "option").map((c) => c.id),
    );
    const self = s.controls.find((c) => c.id === row.id);
    if (!self) return fail("The page replaced this field");
    await perform(t, s, { action: "click", id: row.id }, signal);
    const list = async () => {
      let found: Control[] = [];
      for (let i = 0; i < 4 && !found.length; i++) {
        await sleep(150 * (i + 1));
        s = await observe(t, signal);
        found = s.controls.filter(
          (c) => /^(option|menuitemradio)$/.test(c.role) && !known.has(c.id),
        );
      }
      return found;
    };
    const pick = (options: Control[]) => {
      const { value: hit } = fit(
        { ...row, kind: "select", options: options.map((o) => o.label) },
        value,
      );
      return hit ? options.find((o) => o.label === hit) : undefined;
    };
    let options = await list();
    let hit = pick(options);
    if (!hit && /^(combobox|text|input)$/.test(self.role)) {
      // Long lists only show matches after typing.
      await perform(t, s, { action: "type", id: row.id, value }, signal).catch(
        () => {},
      );
      await sleep(350);
      options = await list();
      hit = pick(options);
    }
    if (!hit) {
      await perform(
        t,
        s,
        { action: "key", id: row.id, value: "Escape" },
        signal,
      ).catch(() => {});
      return fail(
        options.length
          ? "“" +
              value.slice(0, 40) +
              "” is not one of the choices: " +
              options
                .slice(0, 6)
                .map((o) => o.label)
                .join(", ")
          : "This list did not open",
      );
    }
    await perform(t, s, { action: "click", id: hit.id }, signal);
    await sleep(150);
    s = await observe(t, signal);
    const now = s.controls.find((c) => c.id === row.id);
    const shownNow = (now?.field?.value ?? "") + " " + (now?.label ?? "");
    const closed = !s.controls.some((c) => c.id === hit!.id);
    const ok =
      shownNow.includes(hit.label) || (closed && s.text.includes(hit.label));
    return ok
      ? { id: row.id, ok, now: hit.label }
      : fail("The choice was not confirmed");
  } catch (e) {
    signal.throwIfAborted();
    if (e instanceof Guard) throw e;
    return fail("This list could not be used");
  }
}
type Page = {
  s: Snapshot;
  total: number;
  good: number;
  bad: string[];
  blank: Row[];
  skipped: string[];
  signature: string;
};
/** Matches, fills and reads back the fields shown right now. */
async function fillPage(
  t: Task,
  facts: Fact[],
  { signal, ask, save, review }: Tools,
  s: Snapshot,
): Promise<Page | undefined> {
  const say = (x: string) => {
    t.note = x;
    void save(t);
  };
  const started = Date.now();
  const { rows, skipped } = questions(s);
  if (!rows.length) return;
  const signature = rows.map((r) => r.label + r.kind).join("|");
  const online = remote(t.config);
  // Saved details are matched here only, never sent to an online model.
  const shared = facts.filter((f) => !online || f.from !== saved);
  const { pairs, open } = matchExactly(
    rows.filter((r) => !consent(r)),
    facts,
  );
  for (const { row, fact } of pairs) place(row, fact, false);
  // Fields matched on an earlier visit need no model.
  const known = await recall(t.origin);
  const unsure = open.filter((row) => {
    const fact = known(row, allowed(row, facts));
    if (fact) place(row, fact, false);
    return !fact && allowed(row, shared).length;
  });
  if (agrees(t.prompt))
    for (const row of rows.filter(agreement)) {
      row.value = "Yes";
      row.source = "Your message";
    }
  for (let i = 0; i < unsure.length; i += 30) {
    const part = unsure.slice(i, i + 30);
    say("Matching " + unsure.length + " fields to your details…");
    const q = matchRequest(part, shared);
    const reply = parseObject(
      await ask({
        system: matchSystem,
        prompt: q.prompt,
        schema: q.schema,
        maxTokens: 200 + part.length * 16,
      }),
    );
    signal.throwIfAborted();
    part.forEach((row, n) => {
      const fact = allowed(row, shared).find((f) => f.id === reply[q.keys[n]]);
      if (fact) place(row, fact, true);
    });
  }
  t.log.push({
    action: "read",
    label:
      "Matched " +
      rows.filter((r) => r.value).length +
      " of " +
      rows.length +
      " fields to your details",
    ms: Date.now() - started,
    ok: true,
  });
  let picked: { id: number; value: string }[];
  if (t.config.auto)
    picked = rows.filter(ready).map(({ id, value }) => ({ id, value }));
  else {
    t.form = { rows, skipped };
    picked = await review(
      "Check each value and its source. Nothing is filled until you approve, and nothing is submitted.",
    );
    delete t.form;
  }
  signal.throwIfAborted();
  let fills;
  try {
    fills = changes(rows, picked);
  } catch {
    throw new Guard(
      "A choice no longer matches the form. Resume to review it.",
    );
  }
  const row = (id: number) =>
    rows.find((r) => r.id === id || r.ids?.includes(id));
  const lists = fills.filter((f) => row(f.id)?.kind === "custom");
  const direct = fills.filter((f) => row(f.id)?.kind !== "custom");
  let results: Filled[] = [];
  if (fills.length) {
    t.status = "Acting";
    say("Filling " + fills.length + " fields…");
  }
  const filling = Date.now();
  if (direct.length) {
    const first = await inject(
      t,
      "fill",
      s,
      undefined,
      signal,
      undefined,
      direct,
    );
    results = first.filled ?? [];
    // Some editors only accept real keystrokes. Retry those one at a time.
    const retry = results.filter((r) => {
      const c = s.controls.find((c) => c.id === r.id);
      return !r.ok && /^(text|long)$/.test(c?.field?.kind ?? "") && !r.now;
    });
    if (retry.length && t.config.trusted)
      for (const r of retry) {
        signal.throwIfAborted();
        const value = direct.find((f) => f.id === r.id)!.value;
        await perform(t, s, { action: "type", id: r.id, value }, signal).catch(
          () => {},
        );
      }
  }
  const chosen: Filled[] = [];
  for (const f of lists)
    chosen.push(await choose(t, row(f.id)!, f.value, signal));
  // Read everything again. A later field can reset an earlier one.
  if (direct.length) {
    const again = lists.length ? await observe(t, signal) : s;
    results =
      (await inject(t, "values", again, undefined, signal, undefined, direct)
        .then((r) => r.filled)
        .catch(() => undefined)) ?? results;
  }
  results = [...results, ...chosen];
  const good = results.filter((r) => r.ok);
  if (fills.length)
    t.log.push({
      action: "type",
      label:
        "Filled and checked " + good.length + " of " + fills.length + " fields",
      ms: Date.now() - filling,
      ok: good.length > 0,
    });
  t.note = "";
  const done = new Set(picked.map((p) => p.id));
  if (t.config.history && !(await private_(t)))
    await learn(
      t.origin,
      // Only keep matches the person left unchanged.
      rows.filter((r) =>
        picked.some((p) => p.id === r.id && p.value === r.value),
      ),
      new Set(good.map((r) => row(r.id)?.id ?? 0)),
    ).catch(() => {});
  return {
    s,
    signature,
    total: fills.length,
    good: good.length,
    bad: results
      .filter((r) => !r.ok)
      .map(
        (r) =>
          (row(r.id)?.label ?? "Field") + ": " + (r.error ?? "not confirmed"),
      ),
    blank: rows.filter((r) => !done.has(r.id) && !r.now),
    skipped,
  };
}
const private_ = async (t: Task) =>
  !!(await chrome.tabs.get(t.tab).catch(() => undefined))?.incognito;
const nextWords =
  /^(next|continue|proceed|save (?:and|&) (?:continue|next|proceed))\b/i;
const submitWords = /^(submit|send|apply|register|sign up)\b/i;
const moreSubmitWords =
  /^(save|finish|complete|create|add|request|book|join|done|confirm)\b/i;
function buttons(s: Snapshot) {
  const all = s.controls.filter(
    (c) => c.clickable && !c.sensitive && !c.link && !c.field,
  );
  const only = (list: Control[]) => (list.length === 1 ? list[0] : undefined);
  const next = only(all.filter((c) => nextWords.test(c.label)));
  return {
    next,
    submit:
      only(all.filter((c) => submitWords.test(c.label))) ??
      (next
        ? undefined
        : (only(all.filter((c) => c.submits)) ??
          only(all.filter((c) => moreSubmitWords.test(c.label))))),
  };
}
export type Outcome = {
  state: "accepted" | "rejected" | "unclear";
  text: string;
};
/** Looks for evidence that the page took the form. Never assumes it. */
export async function outcome(
  t: Task,
  before: Snapshot,
  signal: AbortSignal,
): Promise<Outcome> {
  const old = new Set(before.text.split("\n").map((x) => x.trim()));
  const count = (s: Snapshot) => questions(s).rows.length;
  let s = before;
  for (let i = 0; i < 9; i++) {
    await sleep(i < 3 ? 250 : 700);
    try {
      s = await observe(t, signal);
    } catch (e) {
      signal.throwIfAborted();
      return {
        state: "unclear",
        text: "The page moved to another site or stopped responding.",
      };
    }
    const errors = s.controls.filter((c) => c.field?.error);
    if (errors.length)
      return {
        state: "rejected",
        text: errors
          .slice(0, 5)
          .map((c) => c.label + ": " + c.field!.error)
          .join("; "),
      };
    const said = s.text
      .split("\n")
      .map((x) => x.trim())
      .find((x) => x && !old.has(x) && x.length < 300 && confirms(x));
    if (said)
      return { state: "accepted", text: "The page says: “" + said + "”" };
    if (s.url !== before.url && count(s) < Math.min(2, count(before)))
      return { state: "accepted", text: "The page moved on after submitting." };
  }
  return { state: "unclear", text: "The page gave no clear confirmation." };
}
/** Gives the page time to show its next step. */
async function moved(
  t: Task,
  page: Page,
  signal: AbortSignal,
): Promise<Snapshot | undefined> {
  for (let i = 0; i < 10; i++) {
    await sleep(i < 3 ? 200 : 600);
    const s = await observe(t, signal);
    if (s.wall) throw new Guard(wallNote);
    if (s.controls.some((c) => c.field?.error)) return;
    const now = questions(s)
      .rows.map((r) => r.label + r.kind)
      .join("|");
    if (now !== page.signature || s.url !== page.s.url) return s;
  }
}
export type FormResult = {
  report: string;
  submitted?: Outcome;
  reason?: string;
};
/** Fills a form, including one spread over several pages. */
export async function fillForm(
  t: Task,
  facts: Fact[],
  tools: Tools,
): Promise<FormResult> {
  const { signal, approve, save } = tools;
  let s = await observe(t, signal);
  const pages: Page[] = [];
  const text = (...end: string[]) => {
    const all = <T>(get: (p: Page) => T[]) => pages.flatMap(get);
    const sum = (get: (p: Page) => number) =>
      pages.reduce((n, p) => n + get(p), 0);
    const bad = all((p) => p.bad),
      blank = all((p) => p.blank.map((r) => r.label)),
      skipped = [...new Set(all((p) => p.skipped))];
    return [
      sum((p) => p.total)
        ? "Filled **" +
          sum((p) => p.good) +
          " of " +
          sum((p) => p.total) +
          "** fields" +
          (pages.length > 1 ? " over " + pages.length + " steps" : "") +
          " and read each one back."
        : "No fields were filled.",
      bad.length ? "Check these yourself:\n" + bullets(bad) : "",
      blank.length ? "Left blank:\n" + bullets(blank) : "",
      skipped.length ? "For you to enter:\n" + bullets(skipped) : "",
      ...end,
    ]
      .filter(Boolean)
      .join("\n\n");
  };
  for (;;) {
    tools.checkTime();
    if (s.wall) throw new Guard(wallNote);
    const page = await fillPage(t, facts, tools, s);
    if (!page) {
      if (!pages.length)
        throw new Guard("I couldn’t find any fields to fill on this page.");
    } else {
      pages.push(page);
      if (!page.total && !t.config.auto)
        return {
          report: "No fields were selected, so I left the form unchanged.",
          reason: "Nothing to fill",
        };
      if (page.bad.length || page.blank.some((r) => r.required))
        return {
          report: text(
            wantsSubmit(t.prompt)
              ? "I haven’t submitted it because something still needs you."
              : "I haven’t submitted the form.",
          ),
          reason: page.bad.length
            ? "Some fields were not accepted: " +
              page.bad.slice(0, 3).join("; ")
            : "Missing: " +
              page.blank
                .filter((r) => r.required)
                .map((r) => r.label)
                .slice(0, 5)
                .join(", "),
        };
    }
    s = await observe(t, signal);
    const { next, submit } = buttons(s);
    if (next && !submit && t.config.auto && page && pages.length < 15) {
      if (/save/i.test(next.label) && !t.config.autoSave)
        await approve(
          t.origin + "\nClick “" + next.label + "”? It may save this step.",
        );
      t.status = "Acting";
      await perform(t, s, { action: "click", id: next.id }, signal);
      t.log.push({
        action: "click",
        label: "click · " + next.label,
        ms: 0,
        ok: true,
      });
      const after = await moved(t, { ...page, s }, signal);
      if (!after)
        return {
          report: text("The page did not move past this step."),
          reason: "The page did not move past a step",
        };
      const signature = questions(after)
        .rows.map((r) => r.label + r.kind)
        .join("|");
      if (signature && pages.some((p) => p.signature === signature))
        return {
          report: text("The page returned to an earlier step, so I stopped."),
          reason: "The page returned to an earlier step",
        };
      s = after;
      continue;
    }
    if (!wantsSubmit(t.prompt))
      return { report: text("I haven’t submitted the form.") };
    if (!submit)
      return {
        report: text(
          "I couldn’t identify one submit button, so please submit it yourself.",
        ),
        reason: "No single submit button",
      };
    const click = { action: "click" as const, id: submit.id };
    // You asked for this form to be sent, so only other risks are checked.
    const risk = stopFor(
      submit.label.replace(/\b(send|message|post)\b/gi, " "),
    );
    if (!t.config.auto || !t.config.autoSave || risk) {
      await inject(t, "preview", s, click, signal).catch(() => {});
      await approve(
        t.origin +
          "\nClick “" +
          submit.label +
          "” to submit this form?" +
          (risk ? "\nAsking because " + risk + "." : ""),
      );
    }
    t.status = "Acting";
    t.committed = true;
    await save(t);
    await perform(t, s, click, signal);
    t.log.push({
      action: "click",
      label: "click · " + submit.label,
      ms: 0,
      ok: true,
    });
    const result = await outcome(t, s, signal);
    return {
      submitted: result,
      report: text(
        "I clicked **" + plain(submit.label) + "**. " + plain(result.text),
        result.state === "accepted"
          ? ""
          : "Check the page before trying again, so it isn’t sent twice.",
      ),
    };
  }
}
export async function runForm(t: Task, sources: Source[], tools: Tools) {
  const facts = await gather(
    sources,
    tools.ask,
    (x) => {
      t.note = x;
      void tools.save(t);
    },
    remote(t.config),
  );
  tools.signal.throwIfAborted();
  t.answer = (await fillForm(t, facts, tools)).report;
}
/** Uses one CSV row as the only source for one copy of the form. */
export async function formRow(
  t: Task,
  row: Record<string, string>,
  extra: Source[],
  tools: Tools,
): Promise<RowResult> {
  const facts: Fact[] = [];
  const add = (name: string, value: string, from: string) => {
    if (name && value && !facts.some((f) => f.name === name && f.from !== from))
      facts.push({ id: "d" + (facts.length + 1), name, value, from });
  };
  for (const [name, value] of Object.entries(row)) add(name, value, "This row");
  for (const s of extra)
    for (const f of readFacts(s.text, s.name).facts)
      add(f.name, f.value, s.name);
  const r = await fillForm(t, facts, tools);
  return {
    name: rowName(row),
    ok: r.submitted?.state === "accepted",
    state: r.submitted
      ? r.submitted.state === "accepted"
        ? "Submitted"
        : r.submitted.state === "rejected"
          ? "Not accepted. " + r.submitted.text
          : "Unclear. " + r.submitted.text
      : "Not submitted. " + (r.reason ?? "Something needs you"),
  };
}
export const rowName = (row: Record<string, string>) =>
  Object.values(row).filter(Boolean).slice(0, 2).join(", ").slice(0, 80) ||
  "Empty row";
