import { finished, type Task, type Turn } from "../shared/types";

// Link previously displayed runs only for rendering. This never becomes
// planner context or an automatic transfer between providers.
export function transcript(task: Task | undefined, tasks: Task[]): Turn[] {
  if (!task) return [];
  const turns = [...(task.turns ?? [])];
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const seen = new Set([task.id]);
  let parent = task.parentId;
  while (parent && !seen.has(parent) && turns.length < 120) {
    seen.add(parent);
    const prior = byId.get(parent);
    if (!prior || !finished(prior)) break;
    const messages: Turn[] = [
      ...(prior.turns ?? []),
      {
        role: "user",
        content: prior.geminiQuestion ?? prior.prompt,
        file: prior.fileName,
      },
    ];
    if (prior.answer)
      messages.push({ role: "assistant", content: prior.answer });
    else if (prior.note)
      messages.push({ role: "assistant", content: prior.note });
    turns.unshift(...messages);
    parent = prior.parentId;
  }
  return turns;
}

type View = { id: string; visited: string[] };
export async function restoreView(panelKey: string): Promise<View | undefined> {
  const current = await chrome.windows.getCurrent();
  if (current.incognito) return;
  const windowKey = "openedPanel:" + current.id;
  const session = await chrome.storage.session.get([panelKey, windowKey]);
  if (session[panelKey]) return session[panelKey] as View;
  if (session[windowKey]) return;
  await chrome.storage.session.set({ [windowKey]: true });
  const local = await chrome.storage.local.get(null);
  if (
    (local.settings as { history?: boolean } | undefined)?.history === false ||
    local.lastConversation === ""
  )
    return;
  const latest = Object.entries(local)
    .filter(([k]) => k.startsWith("past:"))
    .map(([, t]) => t as Task)
    .filter((t) => finished(t) && t.config.history)
    .sort((a, b) => b.started - a.started);
  const task = latest.find((t) => t.id === local.lastConversation) ?? latest[0];
  if (!task) return;
  return { id: task.id, visited: [task.id] };
}
