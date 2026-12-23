import { useState } from "react";
import { Sparkles } from "lucide-react";
import type { Config } from "../shared/types";
import { askPrompt, readAnswers } from "../tools/ask";
import { consent, fit } from "../tools/form";
import { AskAI } from "./AskAI";
import { ready, type FormReview as Review, type Row } from "../tools/form";
export type Picks = Record<number, { on: boolean; value: string }>;
/** Suggested ticks. Never replace something already typed without a choice. */
export function suggest(form: Review): Picks {
  return Object.fromEntries(
    form.rows.map((r) => [
      r.id,
      {
        on: ready(r),
        value: r.value,
      },
    ]),
  );
}
export const chosen = (picks: Picks) =>
  Object.entries(picks)
    .filter(([, p]) => p.on)
    .map(([id, p]) => ({ id: Number(id), value: p.value }));
export function FormReview({
  form,
  picks,
  change,
  config,
}: {
  config: Config;
  form: Review;
  picks: Picks;
  change: (next: Picks) => void;
}) {
  const [all, showAll] = useState(false),
    [asking, ask] = useState(false),
    [drafts, mark] = useState<Record<number, string>>({});
  const done = form.rows.filter((r) => r.value && r.value === r.now);
  const known = form.rows.filter((r) => r.value && r.value !== r.now);
  const missing = form.rows.filter((r) => !r.value);
  // Required gaps come first, so nothing important hides below the fold.
  const gaps = [...missing].sort(
    (a, b) => Number(!!b.required && !b.now) - Number(!!a.required && !a.now),
  );
  const open = missing
    .filter((r) => !r.now && r.kind !== "checkbox" && !consent(r))
    .slice(0, 30);
  // Saved details stay on this device unless the person adds them.
  const details = form.rows
    .filter(
      (r) => r.value && !r.draft && !r.source?.startsWith("Saved details"),
    )
    .map((r) => ({ name: r.label, value: r.value }));
  function take(text: string, from: string) {
    const next = { ...picks },
      marks = { ...drafts };
    let n = 0;
    readAnswers(text, open.length).forEach((answer, i) => {
      if (!answer) return;
      const { value } = fit(open[i], answer);
      if (!value) return;
      next[open[i].id] = { on: true, value };
      marks[open[i].id] = "Draft from " + from + ". Check it before you fill.";
      n++;
    });
    if (!n)
      return "No answer here fits the questions. Number each one, such as 1. and 2.";
    change(next);
    mark(marks);
    showAll(true);
    ask(false);
  }
  const line = (r: Row) => {
    const p = picks[r.id] ?? { on: false, value: "" };
    const set = (value: string) =>
      change({ ...picks, [r.id]: { on: value !== "", value } });
    const name = r.label + (r.group ? ", " + r.group : "");
    return (
      <li key={r.id} className={r.guess ? "guess" : ""}>
        <input
          type="checkbox"
          aria-label={"Fill " + name}
          checked={p.on}
          disabled={!p.value && r.kind !== "text" && r.kind !== "long"}
          onChange={(e) =>
            change({ ...picks, [r.id]: { ...p, on: e.target.checked } })
          }
        />
        <div>
          <span className="fieldName">
            {r.label.replace(/\s*\*+$/, "")}
            {r.required && <em> required</em>}
          </span>
          {r.options ? (
            <select
              aria-label={name}
              value={p.value}
              onChange={(e) => set(e.target.value)}
            >
              <option value="">Leave as it is</option>
              {r.options.map((o, i) => (
                <option key={i} value={o}>
                  {o}
                </option>
              ))}
            </select>
          ) : r.kind === "long" ? (
            <textarea
              aria-label={name}
              rows={2}
              maxLength={r.max ?? 5000}
              value={p.value}
              onChange={(e) => set(e.target.value)}
            />
          ) : (
            <input
              aria-label={name}
              type={r.type === "date" ? "date" : "text"}
              maxLength={r.max ?? 5000}
              value={p.value}
              onChange={(e) => set(e.target.value)}
            />
          )}
          <small>
            {p.value && p.value !== r.value
              ? (drafts[r.id] ?? "Typed by you")
              : r.value
                ? (r.guess ? "Check match: " : "") + r.source
                : r.now && r.now !== "No"
                  ? "Now: " + r.now.slice(0, 80)
                  : "Not in your details"}
            {r.note ? ". " + r.note : ""}
            {r.value && r.now && r.now !== "No"
              ? ". Now: " + r.now.slice(0, 80)
              : ""}
          </small>
        </div>
      </li>
    );
  };
  return (
    <div className="formReview">
      {known.length > 0 && <ul>{known.map(line)}</ul>}
      {gaps.length > 0 && (
        <>
          <b className="gapTitle">Needs you ({gaps.length})</b>
          <ul>{(all ? gaps : gaps.slice(0, 6)).map(line)}</ul>
          {!all && gaps.length > 6 && (
            <button className="pill" onClick={() => showAll(true)}>
              Show {gaps.length - 6} more
            </button>
          )}
          {open.length > 0 && !asking && (
            <button className="pill" onClick={() => ask(true)}>
              <Sparkles />
              Ask another AI for drafts
            </button>
          )}
          {asking && (
            <AskAI
              initial={askPrompt(open, details)}
              config={config}
              use={take}
              action="Use these answers"
            />
          )}
        </>
      )}
      {done.length > 0 && (
        <small>
          Already correct:{" "}
          {done
            .map((r) => r.label)
            .join(", ")
            .slice(0, 300)}
        </small>
      )}
      {form.skipped.length > 0 && (
        <small>
          Enter these on the page yourself:{" "}
          {form.skipped.join(", ").slice(0, 300)}
        </small>
      )}
    </div>
  );
}
