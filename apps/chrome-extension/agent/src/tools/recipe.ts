import type { Control, Snapshot } from "../content/page";
import type { Move, Recipe, Task } from "../shared/types";
import type { Action } from "./actions";
const groupOf = (c: Control) => c.field?.group || c.field?.section;
const same = (a = "", b = "") =>
  a.replace(/\s+/g, " ").trim().toLowerCase() ===
  b.replace(/\s+/g, " ").trim().toLowerCase();
/** Describes an action the way a person would find it again. */
export function describe(a: Action, s: Snapshot): Move | undefined {
  if (!("id" in a)) return;
  const c = s.controls.find((x) => x.id === a.id);
  if (!c || c.sensitive) return;
  const action =
    a.action === "type" || a.action === "select" || a.action === "key"
      ? a.action
      : a.action === "click"
        ? "click"
        : undefined;
  if (!action) return;
  const group = groupOf(c);
  const nth = s.controls
    .filter(
      (x) => x.label === c.label && x.role === c.role && groupOf(x) === group,
    )
    .findIndex((x) => x.id === c.id);
  return {
    action,
    label: c.label,
    role: c.role.slice(0, 80),
    ...(group ? { group } : {}),
    ...(nth > 0 ? { nth } : {}),
    ...("value" in a ? { value: a.value } : {}),
  };
}
/** The same control on today's page, or nothing if it is not certain. */
export function locate(m: Move, s: Snapshot): Control | undefined {
  const usable = s.controls.filter((c) => !c.sensitive && !c.field?.locked);
  const named = usable.filter((c) => same(c.label, m.label));
  const steps = [
    named.filter((c) => c.role === m.role && same(groupOf(c), m.group)),
    named.filter((c) => c.role === m.role),
    named,
  ];
  for (const list of steps) {
    if (list.length === 1) return list[0];
    // A recording saves the position only when it was not the first one.
    if (list.length > 1) return list[m.nth ?? 0];
  }
}
/** Removes noise from a recording and turns typed values into inputs. */
export function compact(moves: Move[]) {
  const out: Move[] = [];
  for (const m of moves) {
    const last = out.at(-1);
    const target = (x?: Move) =>
      x && [x.label, x.role, x.group, x.nth].join("|");
    // Typing in one field several times ends with the last text.
    if (
      last &&
      ["type", "select", "check"].includes(m.action) &&
      last.action === m.action &&
      target(last) === target(m)
    )
      out[out.length - 1] = m;
    else out.push(m);
  }
  const names = new Map<string, number>();
  return out.slice(0, 200).map((m) => {
    if (m.action !== "type" && m.action !== "select") return m;
    const base = (m.label.replace(/[*:]+\s*$/, "").trim() || "Text").slice(
      0,
      100,
    );
    const n = (names.get(base) ?? 0) + 1;
    names.set(base, n);
    return { ...m, input: n > 1 ? base + " " + n : base };
  });
}
export const inputs = (r: Pick<Recipe, "moves">) =>
  r.moves
    .filter((m) => m.input)
    .map((m) => ({ name: m.input!, value: m.value ?? "" }));
export function withInputs(r: Recipe, values: Record<string, string>): Recipe {
  const by = new Map(
    Object.entries(values).map(([k, v]) => [k.trim().toLowerCase(), v]),
  );
  return {
    ...r,
    moves: r.moves.map((m) => {
      // An empty value stays empty. The recorded one belongs to someone else.
      const v = m.input ? by.get(m.input.toLowerCase()) : undefined;
      return v === undefined ? m : { ...m, value: v };
    }),
  };
}
export const canSave = (t: Task) =>
  t.status !== "Error" && !t.demo && !!t.trace?.length && !t.batch && !t.recipe;
export const sentence = (m: Move) =>
  m.action === "go"
    ? "Open " + m.label
    : m.action === "type"
      ? "Type in “" + m.label + "”"
      : m.action === "select"
        ? "Choose in “" + m.label + "”"
        : m.action === "check"
          ? (m.value === "false" ? "Untick “" : "Tick “") + m.label + "”"
          : m.action === "key"
            ? "Press " + m.value + " in “" + m.label + "”"
            : "Click “" + m.label + "”";
