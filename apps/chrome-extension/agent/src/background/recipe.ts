import type { Snapshot } from "../content/page";
import type { Move, Recipe, RowResult, Task } from "../shared/types";
import type { Action } from "../tools/actions";
import { Guard, site } from "../tools/actions";
import { fit, questions } from "../tools/form";
import { locate, sentence, withInputs } from "../tools/recipe";
import { inject, load, observe, perform, sleep, Stale } from "./control";
import { outcome, rowName, type Tools } from "./form";
export type Gate = (a: Action, s: Snapshot, note: string) => Promise<void>;
export async function goTo(t: Task, url: string, signal: AbortSignal) {
  if (site(url, t.config) !== t.origin)
    throw new Guard("This automation starts on another site. Open it there.");
  await load(t, url, signal);
}
/** Repeats saved steps on today's page. No model takes part. */
export async function replay(
  t: Task,
  recipe: Recipe,
  { signal, save, checkTime }: Tools,
  gate: Gate,
) {
  let last: Snapshot | undefined;
  for (const [i, m] of recipe.moves.entries()) {
    if (i < (t.step ?? 0)) continue;
    checkTime();
    t.note =
      "Step " + (i + 1) + " of " + recipe.moves.length + ". " + sentence(m);
    t.status = "Thinking";
    await save(t);
    const started = Date.now();
    let s: Snapshot | undefined, c;
    // Pages load at different speeds. Wait for the control, never guess one.
    for (let k = 0; k < 9 && !c; k++) {
      if (k) await sleep(Math.min(200 * 2 ** k, 2000));
      s = await observe(t, signal);
      if (s.wall)
        throw new Guard(
          "Login or human verification required. Complete it yourself, then start this automation again.",
        );
      c = locate(m, s);
    }
    if (!s || !c) {
      t.step = i + 1;
      throw new Guard(
        "Step " +
          (i + 1) +
          " needs you. I can’t find “" +
          m.label +
          "” on this page. Do this step yourself, then resume to go on from the next one.",
      );
    }
    last = s;
    let a: Action;
    let value = m.value ?? "";
    if (m.action === "select" && !value) {
      t.step = i + 1;
      continue; // An empty cell leaves a list as it is.
    }
    if (m.action === "type" || m.action === "select") {
      const row = questions(s).rows.find((r) => r.id === c!.id);
      const fitted = row ? fit(row, value) : { value };
      if (!fitted.value && value)
        throw new Guard(
          "Step " + (i + 1) + ", “" + m.label + "”: " + fitted.note,
        );
      value = fitted.value;
      a = { action: m.action, id: c.id, value };
    } else if (m.action === "check") {
      if (c.field && String(!!c.field.checked) === value) {
        t.step = i + 1;
        continue;
      }
      a = { action: "click", id: c.id };
    } else if (m.action === "key")
      a = { action: "key", id: c.id, value: "Enter" };
    else a = { action: "click", id: c.id };
    await gate(
      a,
      s,
      sentence({ ...m, value }) + (a.action === "type" ? "\n" + value : ""),
    );
    t.status = "Acting";
    await save(t);
    if ((m.action === "type" || m.action === "select") && c.field) {
      const fills = [{ id: c.id, value }];
      const r = await inject(t, "fill", s, undefined, signal, undefined, fills);
      if (!r.filled?.[0]?.ok && m.action === "type")
        await perform(t, s, a, signal);
      const check = await inject(
        t,
        "values",
        s,
        undefined,
        signal,
        undefined,
        fills,
      );
      if (!check.filled?.[0]?.ok)
        throw new Guard(
          "Step " +
            (i + 1) +
            ", “" +
            m.label +
            "”, was not accepted by the page.",
        );
    } else
      try {
        // Counted first: if this is interrupted, a press is never repeated.
        t.step = i + 1;
        await perform(t, s, a, signal);
      } catch (e) {
        if (!(e instanceof Stale)) throw e;
        t.step = i; // Nothing was pressed.
        throw new Guard(
          "Step " +
            (i + 1) +
            ", “" +
            m.label +
            "”, moved or was covered. Check the page, then resume to try it again.",
        );
      }
    t.step = i + 1;
    t.log.push({
      action: a.action,
      label: sentence(m),
      ms: Date.now() - started,
      ok: true,
    });
    await sleep(120);
  }
  t.note = "";
  return last;
}
/** Runs one job per CSV row and remembers exactly where it is. */
export async function runRows(
  t: Task,
  one: (row: Record<string, string>) => Promise<RowResult>,
  { signal, save, checkTime }: Tools,
) {
  const b = t.batch!;
  const done = new Map<string, number>();
  b.rows
    .slice(0, b.next)
    .forEach((r, i) => done.set(JSON.stringify(Object.values(r)), i + 1));
  let bad = 0;
  while (b.next < b.rows.length) {
    signal.throwIfAborted();
    checkTime();
    const row = b.rows[b.next];
    const key = JSON.stringify(Object.values(row));
    const twin = done.get(key);
    let result: RowResult;
    if (!Object.values(row).some(Boolean))
      result = { name: "Empty row", state: "Skipped, empty", ok: true };
    else if (twin)
      result = {
        name: rowName(row),
        state: "Skipped, same as row " + twin,
        ok: true,
      };
    else {
      if ((b.next || t.round) && !t.step) await goTo(t, b.url, signal);
      t.round++;
      result = await one(row);
    }
    done.set(key, twin ?? b.next + 1);
    b.results.push(result);
    b.next++;
    t.step = 0;
    t.committed = false;
    t.note = "Row " + b.next + " of " + b.rows.length + " finished.";
    await save(t);
    bad = result.ok ? 0 : bad + 1;
    // A form that keeps refusing will refuse the rest too.
    if (bad >= 3 && b.next < b.rows.length) {
      t.answer = rowsReport(t);
      throw new Guard(
        "Three rows in a row did not go through, so I stopped at row " +
          b.next +
          ". Check the page, then resume to continue with the next row.",
      );
    }
    await sleep(600);
  }
  t.answer = rowsReport(t);
}
export function rowsReport(t: Task) {
  const { rows, results } = t.batch!;
  const clean = (x: string) => x.replace(/[*_`[\]<>\\]/g, "");
  const bad = results
    .map((r, i) => ({ ...r, i: i + 1 }))
    .filter((r) => !r.ok || /^Skipped/.test(r.state));
  return [
    "Finished **" +
      results.filter((r) => r.ok && !/^Skipped/.test(r.state)).length +
      " of " +
      rows.length +
      "** rows.",
    bad.length
      ? "Not done:\n" +
        bad
          .slice(0, 30)
          .map(
            (r) =>
              "- Row " + r.i + ", " + clean(r.name) + ": " + clean(r.state),
          )
          .join("\n") +
        (bad.length > 30 ? "\n- and " + (bad.length - 30) + " more" : "")
      : "",
    results.some((r) => /^Unclear/.test(r.state))
      ? "Check the unclear rows on the site before sending them again."
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
export async function recipeRow(
  t: Task,
  recipe: Recipe,
  row: Record<string, string>,
  tools: Tools,
  gate: Gate,
): Promise<RowResult> {
  const last = await replay(t, withInputs(recipe, row), tools, gate);
  const end = last && (await outcome(t, last, tools.signal));
  return {
    name: rowName(row),
    ok: end?.state !== "rejected",
    state:
      end?.state === "rejected"
        ? "Not accepted. " + end.text
        : end?.state === "accepted"
          ? "Done"
          : "Every step ran. " + (end?.text ?? ""),
  };
}
/** Watches the person do a job once. Ends when they press Finish. */
export async function record(
  t: Task,
  signal: AbortSignal,
  save: (t: Task) => Promise<void>,
) {
  t.trace = [];
  t.note =
    "Do the job once on the page. Passwords and payment fields are not recorded.";
  t.status = "Acting";
  await save(t);
  let marked = "";
  while (!signal.aborted) {
    try {
      const tab = await chrome.tabs.get(t.tab);
      if (tab.url && tab.status === "complete" && !tab.pendingUrl) {
        const origin = site(tab.url, t.config);
        if (origin !== t.origin) {
          if (marked !== tab.url) {
            marked = tab.url;
            t.note = "Recording is paused on this site. Go back to continue.";
            await save(t);
          }
        } else {
          // Loading a new document removes the recorder, so start it again.
          const s = await observe(t, signal);
          await inject(t, "record", s, undefined, signal);
          if (marked) {
            marked = "";
            t.note = "Recording your steps.";
            await save(t);
          }
        }
      }
    } catch (e) {
      if (signal.aborted) break;
      if (e instanceof Guard && !/^Destination|^Page/.test(e.message)) throw e;
    }
    await sleep(700);
  }
}
export const addMove = (t: Task, m: Move) => {
  t.trace = [...(t.trace ?? []), m].slice(-300);
};
