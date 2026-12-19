import { pattern, type Task } from "../shared/types";
import { Guard, site, type Action } from "../tools/actions";
import { inject } from "./control";
export async function owned(t: Task, tabId: number) {
  if (!t.tabs.includes(tabId)) throw new Guard("Tab outside task");
  const tab = await chrome.tabs.get(tabId).catch(() => undefined);
  if (!tab || (t.group !== -1 && tab.groupId !== t.group))
    throw new Guard("Tab closed or removed from this task group.");
  return tab;
}
export async function setup(t: Task) {
  await owned(t, t.tab);
  if (t.group !== -1) return;
  t.group = await chrome.tabs.group({ tabIds: [t.tab] });
  const colors = ["green", "blue", "orange", "cyan", "purple"] as const;
  await chrome.tabGroups.update(t.group, {
    title: "Mind IO · " + t.id.slice(0, 4),
    color: colors[t.group % colors.length],
  });
}
async function add(t: Task, id: number, origin: string, signal: AbortSignal) {
  t.opened.push(id);
  t.tabs.push(id);
  try {
    await chrome.tabs.group({ groupId: t.group, tabIds: [id] });
  } catch {
    t.tabs = t.tabs.filter((x) => x !== id);
    t.opened = t.opened.filter((x) => x !== id);
    throw new Guard(
      "Could not group new tab. Check the browser before continuing.",
    );
  }
  signal.throwIfAborted();
  t.tab = id;
  t.origin = origin;
  t.sites[id] = origin;
  await chrome.tabs.update(id, { active: true });
}
export async function cleanup(t: Task) {
  for (const id of [...t.opened]) {
    const tab = await owned(t, id).catch(() => undefined);
    if (!tab) continue;
    await chrome.tabs.remove(id);
    t.tabs = t.tabs.filter((x) => x !== id);
    t.opened = t.opened.filter((x) => x !== id);
  }
}
export async function tabAction(t: Task, a: Action, signal: AbortSignal) {
  const current = await owned(t, t.tab);
  signal.throwIfAborted();
  if (!current.url || site(current.url, t.config) !== t.origin)
    throw new Guard("Site changed.");
  if (a.action === "navigate" || a.action === "open") {
    const origin = site(a.url, t.config);
    if (!(await chrome.permissions.contains({ origins: [pattern(origin)] })))
      throw new Guard("Grant destination access in the panel.");
    signal.throwIfAborted();
    if (a.action === "navigate") {
      await chrome.tabs.update(t.tab, { url: a.url });
      t.origin = origin;
      t.sites[t.tab] = origin;
    } else {
      await inject(t, "clear");
      signal.throwIfAborted();
      const tab = await chrome.tabs.create({
        url: a.url,
        active: false,
        windowId: current.windowId,
      });
      await add(t, tab.id!, origin, signal);
    }
    return true;
  }
  switch (a.action) {
    case "reload":
      await chrome.tabs.reload(t.tab);
      return true;
    case "back":
      await chrome.tabs.goBack(t.tab);
      return true;
    case "forward":
      await chrome.tabs.goForward(t.tab);
      return true;
    case "duplicate": {
      await inject(t, "clear");
      signal.throwIfAborted();
      const tab = await chrome.tabs.duplicate(t.tab);
      if (!tab?.id) throw new Guard("Chrome could not duplicate this tab.");
      await add(t, tab.id, t.origin, signal);
      return true;
    }
    case "switch": {
      const tab = await owned(t, a.tab);
      if (!tab.url) throw new Guard("Tab unavailable");
      const origin = site(tab.url, t.config);
      if (t.sites[a.tab] !== origin)
        throw new Guard("Tab changed sites. Attach it in a new task.");
      await inject(t, "clear");
      signal.throwIfAborted();
      await chrome.tabs.update(a.tab, { active: true });
      t.tab = a.tab;
      t.origin = origin;
      return true;
    }
    case "close": {
      await owned(t, a.tab);
      if (!t.opened.includes(a.tab))
        throw new Guard("Only agent-created tabs can be closed.");
      if (a.tab === t.tab) {
        const next = await owned(t, t.tabs[0]);
        if (!next.url) throw new Guard("Original tab unavailable.");
        const origin = site(next.url, t.config);
        if (t.sites[next.id!] !== origin)
          throw new Guard("Original site changed.");
        await inject(t, "clear");
        signal.throwIfAborted();
        t.tab = next.id!;
        t.origin = origin;
        await chrome.tabs.update(t.tab, { active: true });
      }
      signal.throwIfAborted();
      await chrome.tabs.remove(a.tab);
      t.tabs = t.tabs.filter((x) => x !== a.tab);
      t.opened = t.opened.filter((x) => x !== a.tab);
      return true;
    }
    default:
      return false;
  }
}
