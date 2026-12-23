import { useState } from "react";
import type { FormReview as Review, Row } from "../tools/form";
export type Picks = Record<number, { on: boolean; value: string }>;
/** Suggested ticks. Never replace something already typed without a choice. */
export function suggest(form: Review): Picks {
  return Object.fromEntries(
    form.rows.map((r) => [
      r.id,
      {
        on:
          !!r.value &&
          r.value !== r.now &&
          (!r.now || r.kind === "select" || r.now === "No"),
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
}: {
  form: Review;
  picks: Picks;
  change: (next: Picks) => void;
}) {
  const [all, showAll] = useState(false);
  const done = form.rows.filter((r) => r.value && r.value === r.now);
  const known = form.rows.filter((r) => r.value && r.value !== r.now);
  const missing = form.rows.filter((r) => !r.value);
  // Required gaps come first, so nothing important hides below the fold.
  const gaps = [...missing].sort(
    (a, b) => Number(!!b.required && !b.now) - Number(!!a.required && !a.now),
  );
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
              ? "Typed by you"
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
