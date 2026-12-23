import { fresh, finished, type Task } from "../shared/types";
import { site, Guard } from "../tools/actions";
import { Run, runs, save, finish } from "./run";
import { cleanup } from "./tabs";
import { inject } from "./control";
import { addMove } from "./recipe";
import { armAll, runPlan } from "./plan";
import { message } from "../shared/messages";
import { baseFor } from "../providers/registry";
import { transferIntent } from "../tools/transfer";
import { formIntent } from "../tools/form";
// The toolbar and _execute_action shortcut share this user gesture. There
// is no global panel path, so opening a panel cannot follow unrelated tabs.
void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
chrome.action.onClicked.addListener(({ id: tabId }) => {
  if (tabId === undefined) return;
  void chrome.action.setBadgeText({ text: "" });
  // Send both calls while Chrome still has the toolbar gesture.
  const scoped = chrome.sidePanel.setOptions({
    tabId,
    enabled: true,
    path: "sidepanel.html?tab=" + tabId,
  });
  void Promise.all([scoped, chrome.sidePanel.open({ tabId })])
    .then(() => chrome.action.setBadgeText({ tabId, text: "" }))
    .catch(() => chrome.action.setBadgeText({ tabId, text: "!" }))
    .catch(() => {}); // Tab closed during launch.
});
void chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
const all = async () =>
  Object.entries(await chrome.storage.session.get(null))
    .filter(([k]) => k.startsWith("run:"))
    .map(([, t]) => t as Task);
const ready = (async () => {
  for (const t of await all())
    if (!finished(t) && t.status !== "Paused") {
      const was = t.status;
      t.approval = undefined;
      t.upload = false;
      t.destination = undefined;
      t.review = undefined;
      t.form = undefined;
      if (t.committed) {
        t.status = "Error";
        t.note =
          "The worker restarted during a reviewed action. Check the page before starting another request. Nothing was automatically repeated.";
        await inject(t, "clear").catch(() => {});
        await finish(t);
        continue;
      }
      t.status = "Paused";
      t.note = "Worker restarted. Check the last action before resuming.";
      if (t.chat) {
        t.status = "Error";
        t.note = "The reply was interrupted. Send your message again to retry.";
        await finish(t);
        continue;
      }
      await inject(t, "clear").catch(() => {});
      // Nothing was in progress on the page, so Autopilot can carry on.
      if (
        t.config.auto &&
        was === "Thinking" &&
        !t.recipe &&
        !t.record &&
        (!t.fileName || t.batch) &&
        (t.restarts = (t.restarts ?? 0) + 1) <= 3
      ) {
        void new Run(t).start();
        continue;
      }
      await save(t);
    }
})();
chrome.alarms.onAlarm.addListener(({ name, scheduledTime }) => {
  if (name.startsWith("plan:")) {
    void ready
      .then(all)
      .then((tasks) => runPlan(name.slice(5), scheduledTime, tasks));
    return;
  }
  for (const run of runs.values()) void save(run.t);
});
void armAll();
void chrome.alarms.create("checkpoint", { periodInMinutes: 0.5 });
const reserved = new Set<number>();
async function handle(raw: unknown, s: chrome.runtime.MessageSender) {
  await ready;
  const result = message.safeParse(raw);
  if (!result.success)
    throw new Guard(
      "Invalid control message or settings. Review your provider and limits.",
    );
  const m = result.data;
  const run = m.type === "start" || !m.id ? undefined : runs.get(m.id);
  const panel = chrome.runtime.getURL("sidepanel.html");
  if (
    s.url !== panel &&
    !(s.url?.startsWith(panel) && /^\?tab=\d+$/.test(s.url.slice(panel.length)))
  ) {
    if (m.type === "stop" && run && s.tab?.id === run.t.tab) run.cancel(true);
    if (m.type === "recorded" && run?.t.record && s.tab?.id === run.t.tab) {
      addMove(run.t, m.move);
      await save(run.t);
    }
    return {};
  }
  if (m.type === "recorded") return {};
  if (m.type === "chat") {
    const t = fresh(m.prompt, m.config);
    t.chat = true;
    t.parentId = m.parentId;
    t.tabs = [];
    t.turns = [];
    t.fileName = m.attachment?.name;
    if (m.id) {
      const saved =
        (await chrome.storage.session.get("run:" + m.id))["run:" + m.id] ??
        (await chrome.storage.local.get("past:" + m.id))["past:" + m.id];
      const prior = saved as Task | undefined;
      if (!prior?.chat || !finished(prior) || runs.has(m.id))
        throw new Guard(
          "The previous response is still finishing. Please retry.",
        );
      if (
        prior.config.provider !== t.config.provider ||
        baseFor(prior.config) !== baseFor(t.config)
      )
        throw new Guard(
          "Start a new chat to change providers. Your earlier conversation stays private.",
        );
      t.id = prior.id;
      t.parentId = prior.parentId;
      t.title = prior.title;
      t.turns = [
        ...(prior.turns ?? []),
        { role: "user" as const, content: prior.prompt, file: prior.fileName },
        ...(prior.answer
          ? [{ role: "assistant" as const, content: prior.answer }]
          : []),
      ];
    }
    void new Run(t).converse(m.attachment);
    return { id: t.id };
  }
  if (m.type === "start") {
    if (reserved.has(m.tab)) throw new Guard("Tab already in use.");
    reserved.add(m.tab);
    try {
      const tab = await chrome.tabs.get(m.tab);
      if (
        m.automatic &&
        (!tab.active || tab.pendingUrl || s.url !== panel + "?tab=" + m.tab)
      ) {
        throw new Guard(
          "Return to the tab where you opened Mind IO and try again.",
        );
      }
      if (
        !tab.url ||
        tab.url !== m.url ||
        !m.prompt?.trim() ||
        m.prompt.length > 3000
      )
        throw new Guard("Reattach the page and enter a task.");
      if (
        [...runs.values()].some((r) => r.t.tabs.includes(m.tab)) ||
        (await all()).some((t) => !finished(t) && t.tabs.includes(m.tab))
      )
        throw new Guard("This tab belongs to another task.");
      const t = fresh(
        m.prompt,
        m.config,
        m.tab,
        site(tab.url, m.config),
        m.demo,
      );
      t.parentId = m.parentId;
      t.transfer = m.demo ? undefined : transferIntent(t.prompt);
      if (t.transfer) t.sourceUrl = tab.url;
      t.startUrl = tab.url;
      if (m.record) t.record = true;
      else if (m.recipe) t.recipe = m.recipe;
      if (t.record || t.recipe) t.transfer = undefined;
      const next = new Run(t);
      if (m.attachment) {
        if (
          (!formIntent(t.prompt) && !m.recipe) ||
          t.transfer ||
          m.demo ||
          m.record
        )
          throw new Guard(
            "A file can only be used to fill a form. Start with “Fill this form”.",
          );
        next.details = m.attachment;
        t.fileName = m.attachment.name;
      }
      void next.start();
      return { id: t.id };
    } finally {
      reserved.delete(m.tab);
    }
  }
  if (run) {
    if (
      m.type === "approve" &&
      run.t.approval &&
      m.approval === run.t.approval &&
      run.t.status === "Waiting"
    ) {
      if (
        !!run.t.review !== !!m.reviewedText ||
        !!run.t.form !== !!m.fills ||
        !run.resolve
      )
        throw new Guard("Review the current request again.");
      run.fills = m.fills;
      run.file = m.upload;
      run.reviewedText = m.reviewedText;
      const accept = run.resolve;
      run.resolve = undefined;
      accept(true);
    }
    if (m.type === "pause" || m.type === "stop") run.cancel(m.type === "stop");
    return {};
  }
  const t = (await all()).find((t) => t.id === m.id);
  if (!t) return {};
  if (m.type === "cleanup" && finished(t)) {
    await cleanup(t);
    await save(t);
  }
  if (m.type === "resume" && t.status === "Paused" && !runs.has(t.id)) {
    t.approval = undefined;
    t.upload = false;
    t.destination = undefined;
    // File contents are never stored, so they do not survive a pause.
    if (t.fileName && !t.chat && !t.batch)
      throw new Guard("Start again and attach " + t.fileName + " once more.");
    void new Run(t).start();
  }
  if (m.type === "stop" && !finished(t)) {
    t.status = "Stopped";
    await finish(t);
  }
  return {};
}
chrome.runtime.onMessage.addListener((m, s, reply) => {
  void handle(m, s)
    .then(reply)
    .catch((e) =>
      reply({
        error:
          e instanceof Guard
            ? e.message
            : "Could not start. Check site access.",
      }),
    );
  return true;
});
chrome.tabs.onRemoved.addListener((id) => {
  void chrome.storage.session.remove("panel:" + id);
  for (const run of runs.values()) if (run.t.tab === id) run.cancel(true);
});
