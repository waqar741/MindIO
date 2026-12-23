import { config, recipe as shape } from "../shared/messages";
import {
  arm,
  dropPlan,
  lateBy,
  planKey,
  plans,
  type Plan,
} from "../shared/plan";
import { finished, fresh, pattern, type Task } from "../shared/types";
import { Guard, site } from "../tools/actions";
import { Run } from "./run";
import { cleanup } from "./tabs";
/** Chrome can lose timers in an update, so check them at each start. */
export async function armAll() {
  for (const p of await plans())
    if (!(await chrome.alarms.get(planKey(p.id)))) await arm(p);
}
const note = async (p: Plan, state: string) => {
  // It may have been switched off or changed while it ran.
  const now = (await chrome.storage.local.get(planKey(p.id)))[planKey(p.id)];
  if (now)
    await chrome.storage.local.set({
      [planKey(p.id)]: { ...now, last: { at: Date.now(), state } },
    });
};
const flag = () => void chrome.action.setBadgeText({ text: "!" });
/** Runs a due job in its own background tab, on the rules of Autopilot. */
export async function runPlan(id: string, due: number, tasks: Task[]) {
  const key = planKey(id),
    from = "recipe:" + id;
  const kept = await chrome.storage.local.get([key, from, "settings"]);
  const p = kept[key] as Plan | undefined;
  if (!p) return;
  const saved = shape.safeParse(kept[from]);
  if (!saved.success) return dropPlan(id);
  await arm(p); // First, so a failure never ends the schedule.
  if (Date.now() - due > lateBy)
    return note(p, "Missed. Chrome was closed or the computer was asleep");
  for (const t of tasks)
    if (
      t.plan === id &&
      !finished(t) &&
      (await chrome.tabs.get(t.tab).catch(() => undefined))
    ) {
      flag();
      return note(p, "Skipped. The last run still needs you");
    }
  const recipe = saved.data;
  let tab: number | undefined;
  try {
    const c = {
      ...config.parse(kept.settings ?? {}),
      auto: true,
      autoSave: p.save,
    };
    const origin = site(recipe.url, c);
    if (!(await chrome.permissions.contains({ origins: [pattern(origin)] })))
      throw new Guard("Site access was removed. Save the schedule again");
    const [open] = await chrome.windows.getAll({ windowTypes: ["normal"] });
    if (!open) throw new Guard("Missed. No Chrome window was open");
    // It never takes over the tab the person is using.
    tab = (
      await chrome.tabs.create({
        url: recipe.url,
        active: false,
        windowId: open.id,
      })
    ).id!;
    const t = fresh("Run " + recipe.name, c, tab, origin);
    t.plan = id;
    t.recipe = recipe;
    t.startUrl = recipe.url;
    t.opened = [tab];
    await note(p, "Running");
    await new Run(t).start();
    if (t.status === "Done") {
      await note(p, "Done");
      await cleanup(t); // Nothing left to look at.
    } else {
      flag();
      await note(p, t.status + ". " + t.note.slice(0, 200));
    }
  } catch (e) {
    flag();
    await note(
      p,
      e instanceof Guard
        ? e.message
        : "Could not start. Check your settings, then save the schedule again",
    );
  }
}
