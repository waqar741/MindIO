import { finished, type Task } from "../shared/types";
import type { Row } from "../tools/form";
import type { Fact } from "../tools/form";
// Everything kept on this device, and the rules for clearing it.
const QUOTA = 10_485_760;
const HIGH = QUOTA * 0.75;
export async function prune(keepDays: number, target = HIGH) {
  const local = chrome.storage.local;
  const all = await local.get(null);
  const past = Object.entries(all)
    .filter(([k]) => k.startsWith("past:"))
    .map(([k, t]) => ({ k, t: t as Task, size: JSON.stringify(t).length }))
    .sort((a, b) => a.t.started - b.t.started);
  let used = await local.getBytesInUse(null);
  const old = keepDays ? Date.now() - keepDays * 86400000 : 0;
  const drop: string[] = [];
  for (const [i, { k, t, size }] of past.entries()) {
    if (!finished(t)) continue;
    // Always keep the newest few, even when space is short.
    if (past.length - i <= 5) break;
    if (t.started < old || used > target) {
      drop.push(k);
      used -= size;
    }
  }
  if (drop.length) await local.remove(drop);
  return drop.length;
}
/** Stores a conversation, making room once if the device limit is reached. */
export async function store(key: string, value: object, keepDays: number) {
  try {
    await chrome.storage.local.set({ [key]: value });
  } catch {
    await prune(keepDays, QUOTA * 0.4);
    await chrome.storage.local.set({ [key]: value }).catch(() => {});
  }
}
/** Finished tasks stay in saved history, so drop their working copies. */
export async function tidySession() {
  const all = await chrome.storage.session.get(null);
  const done = Object.entries(all)
    .filter(([k, t]) => k.startsWith("run:") && finished(t as Task))
    .sort(([, a], [, b]) => (b as Task).started - (a as Task).started)
    .slice(20)
    .map(([k]) => k);
  if (done.length) await chrome.storage.session.remove(done);
}
// Which of the person's details answered each field on a site. Names only,
// never the values, so the next visit needs no model for the same form.
type SiteNotes = { used: number; fields: Record<string, string> };
const siteKey = (origin: string) => "site:" + origin;
const fieldKey = (r: Pick<Row, "label" | "group">) =>
  (r.label + "|" + (r.group ?? ""))
    .toLowerCase()
    .replace(/\s+/g, " ")
    .slice(0, 160);
export async function recall(origin: string) {
  const key = siteKey(origin);
  const notes = (await chrome.storage.local.get(key))[key] as
    SiteNotes | undefined;
  return (row: Row, facts: Fact[]) => {
    const name = notes?.fields[fieldKey(row)];
    const found = facts.filter((f) => f.name.toLowerCase() === name);
    return new Set(found.map((f) => f.value)).size === 1 ? found[0] : undefined;
  };
}
export async function learn(origin: string, rows: Row[], used: Set<number>) {
  const key = siteKey(origin);
  const notes = ((await chrome.storage.local.get(key))[key] as
    SiteNotes | undefined) ?? { used: 0, fields: {} };
  for (const r of rows)
    if (r.fact && used.has(r.id)) {
      delete notes.fields[fieldKey(r)];
      notes.fields[fieldKey(r)] = r.fact.toLowerCase();
    }
  notes.fields = Object.fromEntries(Object.entries(notes.fields).slice(-200));
  if (!Object.keys(notes.fields).length) return;
  notes.used = Date.now();
  await chrome.storage.local.set({ [key]: notes });
  const sites = Object.entries(await chrome.storage.local.get(null))
    .filter(([k]) => k.startsWith("site:"))
    .sort(([, a], [, b]) => (b as SiteNotes).used - (a as SiteNotes).used);
  if (sites.length > 100)
    await chrome.storage.local.remove(sites.slice(100).map(([k]) => k));
}
