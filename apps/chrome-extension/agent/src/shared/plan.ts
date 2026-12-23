// When a saved automation runs by itself. Times are local to this computer.
export type Every = "hour" | "day" | "weekdays" | "week";
export type Plan = {
  id: string; // The automation it runs.
  every: Every;
  at: string; // "09:30". An hourly job uses only the minutes.
  day: number; // 0 is Sunday. Used by a weekly job.
  save: boolean; // May it save and submit?
  last?: { at: number; state: string };
};
export const planKey = (id: string) => "plan:" + id;
// A run this late was missed, for example because Chrome was closed.
export const lateBy = 60 * 60000;
export function nextRun(p: Omit<Plan, "id" | "save">, now = Date.now()) {
  const [h, m] = p.at.split(":").map(Number);
  const d = new Date(now);
  d.setSeconds(0, 0);
  if (p.every === "hour") {
    d.setMinutes(m);
    if (d.getTime() <= now) d.setHours(d.getHours() + 1);
    return d.getTime();
  }
  const fits = () =>
    p.every === "week"
      ? d.getDay() === p.day
      : p.every === "weekdays"
        ? d.getDay() % 6 !== 0
        : true;
  d.setHours(h, m);
  // Calendar days, not 24-hour steps, so clock changes keep the same time.
  while (d.getTime() <= now || !fits()) {
    d.setDate(d.getDate() + 1);
    d.setHours(h, m);
  }
  return d.getTime();
}
export const arm = (p: Plan) =>
  chrome.alarms.create(planKey(p.id), { when: nextRun(p) });
export async function savePlan(p: Plan) {
  await chrome.storage.local.set({ [planKey(p.id)]: p });
  await arm(p);
}
export async function dropPlan(id: string) {
  await chrome.alarms.clear(planKey(id));
  await chrome.storage.local.remove(planKey(id));
}
export async function plans() {
  return Object.entries(await chrome.storage.local.get(null))
    .filter(([k]) => k.startsWith("plan:"))
    .map(([, p]) => p as Plan);
}
