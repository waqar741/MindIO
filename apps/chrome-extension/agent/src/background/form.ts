import type { Filled, Snapshot } from "../content/page";
import type { Task } from "../shared/types";
import { Guard } from "../tools/actions";
import { remote } from "../providers/registry";
import {
  allowed,
  changes,
  consent,
  extractSchema,
  extractSystem,
  matchExactly,
  matchRequest,
  matchSystem,
  parseObject,
  place,
  questions,
  quoted,
  readFacts,
  wantsSubmit,
  type Fact,
} from "../tools/form";
import { inject, observe, perform } from "./control";
export type Ask = (q: {
  system: string;
  prompt: string;
  schema: object;
  maxTokens: number;
}) => Promise<string>;
export type Source = { name: string; text: string };
type Tools = {
  signal: AbortSignal;
  ask: Ask;
  save: (t: Task) => Promise<void>;
  review: (note: string) => Promise<{ id: number; value: string }[]>;
  approve: (note: string) => Promise<void>;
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
export async function runForm(
  t: Task,
  sources: Source[],
  { signal, ask, save, review, approve }: Tools,
) {
  const say = (s: string) => {
    t.note = s;
    void save(t);
  };
  const started = Date.now();
  let s: Snapshot = await observe(t, signal);
  if (s.wall)
    throw new Guard(
      "Login or human verification required. Complete it yourself, then resume.",
    );
  const { rows, skipped } = questions(s);
  if (!rows.length)
    throw new Guard("I couldn’t find any fields to fill on this page.");
  const online = remote(t.config);
  const facts = await gather(sources, ask, say, online);
  // Saved details are matched here only, never sent to an online model.
  const shared = facts.filter((f) => !online || f.from !== saved);
  signal.throwIfAborted();
  const { pairs, open } = matchExactly(
    rows.filter((r) => !consent(r)),
    facts,
  );
  for (const { row, fact } of pairs) place(row, fact, false);
  const unsure = open.filter((row) => allowed(row, shared).length);
  if (unsure.length) {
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
        const fact = allowed(row, shared).find(
          (f) => f.id === reply[q.keys[n]],
        );
        if (fact) place(row, fact, true);
      });
    }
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
  t.form = { rows, skipped };
  const picked = await review(
    "Check each value and its source. Nothing is filled until you approve, and nothing is submitted.",
  );
  delete t.form;
  signal.throwIfAborted();
  let fills;
  try {
    fills = changes(rows, picked);
  } catch {
    throw new Guard(
      "A choice no longer matches the form. Resume to review it.",
    );
  }
  if (!fills.length) {
    t.answer = "No fields were selected, so I left the form unchanged.";
    return;
  }
  t.status = "Acting";
  say("Filling " + fills.length + " fields…");
  const filling = Date.now();
  const first = await inject(t, "fill", s, undefined, signal, undefined, fills);
  let results: Filled[] = first.filled ?? [];
  // Some editors only accept real keystrokes. Retry those one at a time.
  const retry = results.filter((r) => {
    const c = s.controls.find((c) => c.id === r.id);
    return !r.ok && /^(text|long)$/.test(c?.field?.kind ?? "") && !r.now;
  });
  if (retry.length && t.config.trusted)
    for (const r of retry) {
      signal.throwIfAborted();
      const value = fills.find((f) => f.id === r.id)!.value;
      await perform(t, s, { action: "type", id: r.id, value }, signal).catch(
        () => {},
      );
    }
  // Read everything again. A later field can reset an earlier one.
  results =
    (await inject(t, "values", s, undefined, signal, undefined, fills)
      .then((r) => r.filled)
      .catch(() => undefined)) ?? results;
  const name = (id: number) =>
    rows.find((r) => r.id === id || r.ids?.includes(id))?.label ?? "Field";
  const good = results.filter((r) => r.ok);
  t.log.push({
    action: "type",
    label:
      "Filled and checked " + good.length + " of " + fills.length + " fields",
    ms: Date.now() - filling,
    ok: good.length > 0,
  });
  const done = new Set(picked.map((p) => p.id));
  const blank = rows.filter((r) => !done.has(r.id) && !r.now);
  const bad = results.filter((r) => !r.ok);
  const list = (names: string[]) =>
    names
      .slice(0, 12)
      .map((x) => "- " + x.replace(/[*_`[\]<>\\]/g, ""))
      .join("\n") +
    (names.length > 12 ? "\n- and " + (names.length - 12) + " more" : "");
  const report = [
    "Filled **" +
      good.length +
      " of " +
      fills.length +
      "** fields and read each one back.",
    bad.length
      ? "Check these yourself:\n" +
        list(bad.map((r) => name(r.id) + ": " + (r.error ?? "not confirmed")))
      : "",
    blank.length ? "Left blank:\n" + list(blank.map((r) => r.label)) : "",
    skipped.length ? "For you to enter:\n" + list(skipped) : "",
  ];
  if (!wantsSubmit(t.prompt)) {
    t.answer = [...report, "I haven’t submitted the form."]
      .filter(Boolean)
      .join("\n\n");
    return;
  }
  if (bad.length || blank.some((r) => r.required)) {
    t.answer = [
      ...report,
      "I haven’t submitted it because something still needs you.",
    ]
      .filter(Boolean)
      .join("\n\n");
    return;
  }
  s = await observe(t, signal);
  const buttons = s.controls.filter(
    (c) =>
      c.clickable &&
      !c.sensitive &&
      !c.link &&
      /^(submit|send|apply|register|sign up)\b/i.test(c.label),
  );
  if (buttons.length !== 1) {
    t.answer = [
      ...report,
      "I couldn’t identify one submit button, so please submit it yourself.",
    ]
      .filter(Boolean)
      .join("\n\n");
    return;
  }
  const click = { action: "click" as const, id: buttons[0].id };
  await inject(t, "preview", s, click, signal).catch(() => {});
  await approve(
    t.origin + "\nClick “" + buttons[0].label + "” to submit this form?",
  );
  t.status = "Acting";
  t.committed = true;
  await save(t);
  await perform(t, s, click, signal);
  t.log.push({
    action: "click",
    label: "click · " + buttons[0].label,
    ms: 0,
    ok: true,
  });
  t.answer = [
    ...report,
    "I clicked **" +
      buttons[0].label.replace(/[*_`[\]<>\\]/g, "") +
      "**. Check the page to confirm it was accepted.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
