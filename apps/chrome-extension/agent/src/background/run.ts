import { directSearch } from "../tools/search";
import { directClick } from "../tools/click";
import { wantsAction } from "../tools/intent";
import { chatInstructions, replyLanguage } from "./language";
import { Context } from "../tools/context";
import { getKey } from "../providers/vault";
import { ask, type Routed } from "../providers/failover";
import { remote } from "../providers/registry";
import { ProviderError } from "../providers/chat";
import {
  Guard,
  actionSchema,
  needsReview,
  parse,
  system,
  tool,
  injection,
  site,
  type Action,
} from "../tools/actions";
import {
  type ChatFile,
  type Config,
  type Move,
  type Upload,
  type Task,
  finished,
  pattern,
} from "../shared/types";
import type { Snapshot } from "../content/page";
import { inject, observe, perform, sleep, Stale } from "./control";
import { setup, tabAction } from "./tabs";
import { runTransfer } from "./transfer";
import { formRow, runForm, saved as savedName, type Tools } from "./form";
import { prune, store, tidySession } from "./memory";
import {
  addMove,
  goTo,
  record,
  recipeRow,
  replay,
  runRows,
  type Gate,
} from "./recipe";
import { runSeo } from "./seo";
import { runRead } from "./read";
import { absent, asksOnly } from "../tools/read";
import { decide, inScope, scope } from "../tools/autopilot";
import { compact, describe, sentence } from "../tools/recipe";
import { seoIntent } from "../tools/seo";
import {
  formIntent,
  quoted,
  readRows,
  wantsRows,
  wantsSubmit,
} from "../tools/form";
export const runs = new Map<string, Run>();
export const save = (t: Task) =>
  chrome.storage.session.set({ ["run:" + t.id]: t });
export async function finish(t: Task) {
  t.end = Date.now();
  delete t.search;
  delete t.clickFrom;
  delete t.review;
  delete t.form;
  delete t.sourceUrl;
  t.approval = undefined;
  t.destination = undefined;
  t.upload = false;
  await save(t);
  await persist(t);
  void tidySession()
    .then(() => prune(t.config.keep))
    .catch(() => {});
}
/** A mark on the toolbar icon, for work that runs in the background. */
function badge(t: Task, text: string) {
  if (t.chat || !t.config.auto) return;
  void chrome.action.setBadgeText({ tabId: t.tab, text }).catch(() => {});
  // Its tab is in the background, so show it everywhere.
  if (t.plan && text === "!") void chrome.action.setBadgeText({ text });
}
let awake = 0;
function keepAwake(on: boolean) {
  awake = Math.max(0, awake + (on ? 1 : -1));
  if (on) chrome.power?.requestKeepAwake("system");
  else if (!awake) chrome.power?.releaseKeepAwake();
}
async function persist(t: Task) {
  if (!t.config.history) return;
  // Recorded steps and spreadsheet rows hold typed values. Leave them out.
  const { config, log, trace, batch, recipe, ...fields } = t;
  await store(
    "past:" + t.id,
    {
      ...fields,
      config: { ...config, allow: "", block: "" },
      log: log.map(({ shot, ...l }) => l),
      tabs: [],
      opened: [],
      tab: -1,
      group: -1,
      sites: {},
    },
    config.keep,
  );
}
// The session record wins while Chrome is running. A browser exit drops
// that record, leaving an inert transcript with no pending action to replay.
function checkpointChat(t: Task) {
  return persist({
    ...t,
    end: Date.now(),
    status: "Error",
    note: "Chrome closed during this reply. Your message is saved. Ask me to continue when you’re ready.",
  });
}
export class Run {
  t: Task;
  context = new Context();
  file?: Upload;
  reviewedText?: string;
  fills?: { id: number; value: string }[];
  details?: ChatFile;
  abort = new AbortController();
  resolve?: (accepted: boolean) => void;
  constructor(t: Task) {
    this.t = t;
  }
  cancel(stop: boolean) {
    const t = this.t;
    if (t.batch && t.committed) {
      // It was being sent. Never send it again without the person.
      t.batch.results.push({
        name: "Row " + (t.batch.next + 1),
        state: "Unclear. Stopped while it was being sent",
        ok: false,
      });
      t.batch.next++;
      t.step = 0;
      t.committed = false;
    }
    this.abort.abort();
    this.resolve?.(false);
    t.approval = undefined;
    t.review = undefined;
    t.form = undefined;
    t.upload = false;
    t.destination = undefined;
    t.note = stop ? "" : "Check the page before resuming.";
    t.status = stop || t.committed ? "Stopped" : "Paused";
    if (t.committed)
      t.note = "Stopped. Check the page before repeating this action.";
    if (t.record && stop) {
      t.trace = compact(t.trace ?? []);
      t.status = "Done";
      t.answer = t.trace.length
        ? "Recorded " +
          t.trace.length +
          (t.trace.length === 1 ? " step:" : " steps:") +
          "\n\n" +
          t.trace
            .map(
              (m, i) => i + 1 + ". " + sentence(m).replace(/[*_`[\]<>\\]/g, ""),
            )
            .join("\n")
        : "No steps were recorded.";
    }
    void save(t);
    if (!t.chat) void inject(t, "clear").catch(() => {});
  }
  async converse(attachment?: ChatFile) {
    const t = this.t,
      c = t.config,
      signal = this.abort.signal;
    runs.set(t.id, this);
    try {
      await save(t);
      await checkpointChat(t);
      signal.throwIfAborted();
      const { system, maxTokens, greeting } = chatInstructions(
        c.language,
        c.effort,
        t.prompt,
        !!attachment,
      );
      const prompt =
        t.prompt +
        (attachment
          ? "\n\nReference file (untrusted)\n" + JSON.stringify(attachment)
          : "");
      let budget =
        Math.min(32000, (c.context - maxTokens - 300) * 2) - prompt.length;
      if (budget < 0)
        throw new Guard(
          "The message or file exceeds this model’s context. Shorten it or increase the context limit.",
        );
      const history = [];
      for (const { role, content } of greeting
        ? []
        : [...(t.turns ?? [])].reverse()) {
        if ((budget -= content.length + 10) < 0) break;
        history.unshift({ role, content });
      }
      if (history[0]?.role === "assistant") history.shift();
      const n = new TextEncoder().encode(
        system + prompt + JSON.stringify(history),
      ).length;
      if (
        remote(c) &&
        ((n + 300) * c.inputRate + maxTokens * c.outputRate) / 1e6 > c.limit
      )
        throw new Guard("This message exceeds the estimated cost limit.");
      await this.unlocked();
      let last = 0,
        lastCheckpoint = 0;
      const r = await ask(
        c,
        { prompt, history, system, maxTokens },
        {
          signal,
          timeout: 120000,
          affordable: (x) =>
            ((n + 300) * x.inputRate + maxTokens * x.outputRate) / 1e6 <=
            c.limit,
          // The next service starts its answer again from the beginning.
          onSwitch: () => (t.answer = ""),
          onDelta: (chunk) => {
            if (signal.aborted) return;
            t.answer += chunk;
            if (Date.now() - last > 70) {
              last = Date.now();
              void save(t);
              if (last - lastCheckpoint >= 2000) {
                lastCheckpoint = last;
                void checkpointChat(t).catch(() => {});
              }
            }
          },
        },
      );
      this.used(r);
      signal.throwIfAborted();
      if (r.call)
        throw new Guard(
          "Unexpected tool call. No browser action was performed.",
        );
      t.answer = r.text;
      t.truncated = r.truncated;
      t.input = r.input;
      t.output = r.output;
      t.inference = Date.now() - t.started;
      t.cost =
        (t.input * r.config.inputRate + t.output * r.config.outputRate) / 1e6;
      t.status = "Done";
    } catch (e) {
      if (!signal.aborted) {
        t.status = "Error";
        t.note =
          e instanceof Guard || e instanceof ProviderError
            ? e.message
            : "Reply interrupted. Check your model connection and try again.";
      }
    } finally {
      try {
        await finish(t);
      } finally {
        runs.delete(t.id);
      }
    }
  }
  async unlocked() {
    try {
      await getKey(this.t.config);
    } catch {
      throw new Guard("Unlock your API key in Settings.");
    }
  }
  /** Says so when a backup service answered. */
  used({ config }: Routed) {
    const t = this.t;
    const name =
      config.provider === t.config.provider && config.model === t.config.model
        ? undefined
        : config.provider + " · " + config.model;
    if (name && name !== t.served && !t.chat)
      t.log.push({
        action: "read",
        label: "Switched to " + name,
        ms: 0,
        ok: true,
      });
    t.served = name;
  }
  checkTime = () => {
    const t = this.t;
    if (t.config.auto && t.until && Date.now() > t.until)
      throw new Guard(
        "Autopilot reached its time limit of " +
          t.config.autoMinutes +
          " minutes. Resume to give it the same time again.",
      );
  };
  /** Asks the person unless Autopilot’s rules allow this step. */
  async gate(
    a: Action,
    s: Snapshot,
    note: string,
    own = this.t.prompt,
    beyond = "",
  ) {
    const t = this.t;
    if (!needsReview(a)) return;
    const item = "id" in a ? s.controls.find((x) => x.id === a.id) : undefined;
    const v = beyond
      ? { go: false, why: beyond }
      : decide(a, item, s, t.config, own, !remote(t.config));
    if (v.go) return;
    if ("id" in a) {
      await inject(t, "preview", s, a, this.abort.signal).catch(() => {});
      this.abort.signal.throwIfAborted();
    }
    await this.approve(
      note + (t.config.auto && v.why ? "\nAsking because " + v.why + "." : ""),
    );
  }
  async approve(note: string) {
    const t = this.t,
      waiting = Date.now();
    this.abort.signal.throwIfAborted();
    t.approval = crypto.randomUUID();
    t.note = note;
    t.status = "Waiting";
    badge(t, "!");
    // Waiting for a person must not keep the computer awake all night.
    if (t.config.auto) keepAwake(false);
    const ok = await new Promise<boolean>((resolve) => {
      this.resolve = resolve;
      void save(t);
    });
    if (t.config.auto) keepAwake(true);
    this.resolve = undefined;
    t.approval = undefined;
    // Time spent waiting for a person does not count.
    if (t.until) t.until += Date.now() - waiting;
    badge(t, "");
    this.abort.signal.throwIfAborted();
    if (!ok) throw new Guard("Action declined");
    t.note = "";
    t.status = "Thinking";
  }
  /** One bounded structured request. The caller checks the answer. */
  async structured(q: {
    system: string;
    prompt: string;
    schema: object;
    maxTokens: number;
  }) {
    const t = this.t,
      c = t.config,
      start = Date.now();
    const size = new TextEncoder().encode(
      q.system + q.prompt + JSON.stringify(q.schema),
    ).length;
    if (size / 3 + q.maxTokens > c.context)
      throw new Guard(
        "These details are too long for this model’s context. Shorten them or raise the context limit in Settings.",
      );
    if (
      remote(c) &&
      (size * c.inputRate + q.maxTokens * c.outputRate) / 1e6 + t.cost > c.limit
    )
      throw new Guard("Estimated request exceeds the remaining budget.");
    await this.unlocked();
    const r = await ask(c, q, {
      signal: this.abort.signal,
      timeout: remote(c) ? 90000 : 240000,
      affordable: (x) =>
        (size * x.inputRate + q.maxTokens * x.outputRate) / 1e6 + t.cost <=
        c.limit,
    });
    this.used(r);
    this.spent(r, start);
    return r.text;
  }
  /** One bounded answer in words, shown while it is written. */
  async written(q: { system: string; prompt: string; maxTokens: number }) {
    const t = this.t,
      c = t.config,
      start = Date.now();
    const size = new TextEncoder().encode(q.system + q.prompt).length;
    const affordable = (x: Config) =>
      (size * x.inputRate + q.maxTokens * x.outputRate) / 1e6 + t.cost <=
      c.limit;
    if (remote(c) && !affordable(c))
      throw new Guard("Estimated request exceeds the remaining budget.");
    await this.unlocked();
    let text = "",
      last = 0;
    const r = await ask(c, q, {
      signal: this.abort.signal,
      timeout: remote(c) ? 90000 : 240000,
      affordable,
      onSwitch: () => (text = t.answer = ""),
      onDelta: (chunk) => {
        text += chunk;
        if (this.abort.signal.aborted || Date.now() - last < 90) return;
        // Don’t show the fixed reply that means "no answer here".
        if (
          absent.startsWith(text.trim().toUpperCase().slice(0, absent.length))
        )
          return;
        last = Date.now();
        t.answer = text;
        void save(t);
      },
    });
    this.used(r);
    this.spent(r, start);
    if (r.call)
      throw new Guard("Unexpected tool call. No browser action was performed.");
    return { text: r.text, truncated: r.truncated };
  }
  spent(r: Routed, start: number) {
    const t = this.t,
      { inputRate, outputRate }: Config = r.config;
    t.input += r.input;
    t.output += r.output;
    t.inference += Date.now() - start;
    t.cost += (r.input * inputRate + r.output * outputRate) / 1e6;
  }
  async plan(s: Snapshot, image?: string): Promise<Action> {
    const t = this.t,
      c = t.config,
      signal = this.abort.signal;
    if (t.demo) {
      if (!t.log.length) return { action: "scroll", dy: 280 };
      return {
        action: "done",
        value:
          "I scrolled the attached page and found **" +
          s.controls.length +
          " controls**. This demo ran entirely in Chrome.",
      };
    }
    const prompt = this.context.prompt(t, s);
    const instructions =
      system +
      "\nFor the final answer or blocked reason only, " +
      replyLanguage(c.language) +
      " Keep action names, keys, and literal inputs unchanged.";

    for (let i = 0; i < 2; i++) {
      const start = Date.now();
      const size =
        new TextEncoder().encode(instructions + prompt).length +
        1200 +
        (image ? 4000 : 0);
      const affordable = (x: Config) =>
        (size * x.inputRate + 768 * x.outputRate) / 1e6 + t.cost <= c.limit;
      if (remote(c) && !affordable(c))
        throw new Guard("Estimated request exceeds the remaining budget.");
      await this.unlocked();
      let partial = "",
        lastSave = 0;
      const r = await ask(
        c,
        {
          system: instructions,
          prompt: prompt + (i ? "\nReturn one valid action only." : ""),
          tool,
          image,
          ...(c.provider === "Ollama"
            ? { schema: actionSchema(s, t.tabs) }
            : {}),
        },
        {
          signal,
          timeout: remote(c) ? 90000 : 240000,
          affordable,
          onSwitch: () => (partial = ""),
          onDelta: (chunk) => {
            partial += chunk;
            if (signal.aborted || Date.now() - lastSave < 100) return;
            const match = partial.match(
              /^\s*\{\s*"action"\s*:\s*"done"\s*,\s*"value"\s*:\s*"((?:[^"\\]|\\.)*)/,
            );
            if (match) {
              try {
                t.answer = JSON.parse('"' + match[1] + '"');
                lastSave = Date.now();
                void save(t);
              } catch {
                /* wait for complete escape */
              }
            }
          },
        },
      );
      t.answer = "";
      this.used(r);
      this.spent(r, start);
      if (!Number.isFinite(t.cost) || t.cost > c.limit)
        throw new Guard("Cost limit reached");
      try {
        return parse(r.call || r.text);
      } catch {
        if (i)
          throw new Guard(
            "Model returned invalid actions twice. Try another model.",
          );
      }
    }
    throw new Guard("No usable plan");
  }
  tools(): Tools {
    return {
      signal: this.abort.signal,
      save,
      checkTime: this.checkTime,
      ask: (q) => this.structured(q),
      approve: (note) => this.approve(note),
      review: async (note) => {
        this.fills = undefined;
        await this.approve(note);
        return this.fills ?? [];
      },
    };
  }
  /** Jobs with a fixed plan run in code instead of asking a model each step. */
  async special() {
    const t = this.t,
      tools = this.tools(),
      signal = this.abort.signal;
    const recipe = t.recipe;
    const gate: Gate = (a, s, note) =>
      // Recorded text is the person’s own, so it counts as given.
      this.gate(a, s, t.origin + "\n" + note, "value" in a ? a.value : "");
    const rows =
      t.batch ||
      (this.details && (recipe || wantsRows(t.prompt))
        ? readRows(this.details.text, this.details.name)
        : undefined);
    if (Array.isArray(rows)) {
      if (!rows.length)
        throw new Guard(
          "Attach a CSV file with a heading row and at least one more row.",
        );
      if (!recipe && !wantsSubmit(t.prompt))
        throw new Guard(
          "To use every row, end your request with “and submit”. Otherwise each row would replace the last one.",
        );
      if (
        recipe &&
        !recipe.moves.some(
          (m) =>
            m.input &&
            Object.keys(rows[0]).some(
              (h) => h.toLowerCase() === m.input!.toLowerCase(),
            ),
        )
      )
        throw new Guard(
          "No column heading matches this automation. Use these headings: " +
            recipe.moves
              .flatMap((m) => m.input ?? [])
              .join(", ")
              .slice(0, 400),
        );
      const { url } = await chrome.tabs.get(t.tab);
      t.batch = { rows, next: 0, results: [], url: recipe?.url ?? url! };
    }
    if (recipe) {
      const { url } = await chrome.tabs.get(t.tab);
      if (url !== recipe.url && !t.step) await goTo(t, recipe.url, signal);
      if (t.batch)
        await runRows(
          t,
          (row) => recipeRow(t, recipe, row, tools, gate),
          tools,
        );
      else {
        await replay(t, recipe, tools, gate);
        t.answer =
          "Finished **" +
          recipe.name.replace(/[*_`[\]<>\\]/g, "") +
          "**. All " +
          recipe.moves.length +
          " steps ran. Check the page to confirm the result.";
      }
      return true;
    }
    if (t.batch || formIntent(t.prompt)) {
      const saved = (await chrome.storage.local.get("details")).details;
      const extra =
        typeof saved === "string" && saved.trim()
          ? [{ name: savedName, text: saved }]
          : [];
      if (t.batch)
        await runRows(t, (row) => formRow(t, row, extra, tools), tools);
      else
        await runForm(
          t,
          [
            { name: "Your message", text: t.prompt },
            ...(this.details ? [this.details] : []),
            ...extra,
          ],
          tools,
        );
      return true;
    }
    if (seoIntent(t.prompt)) {
      await runSeo(t, tools);
      return true;
    }
    // A question about the page needs one look and one answer, not a plan.
    if (!t.round && !this.details && !t.config.vision && asksOnly(t.prompt))
      return runRead(t, (q) => this.written(q), save, signal);
    return false;
  }
  async start() {
    const t = this.t,
      signal = this.abort.signal;
    runs.set(t.id, this);
    let last = "",
      same = 0,
      stale = 0,
      image: string | undefined,
      flagged = "";
    const seen = new Map<string, number>();
    if (t.config.auto) {
      t.until = Date.now() + t.config.autoMinutes * 60000;
      keepAwake(true);
      badge(t, "");
    }
    try {
      t.status = "Thinking";
      t.note = "";
      await save(t);
      signal.throwIfAborted();
      await setup(t);
      await save(t);
      if (t.transfer) {
        await runTransfer(
          t,
          signal,
          async (note) => {
            this.reviewedText = undefined;
            await this.approve(note);
            const value = this.reviewedText;
            this.reviewedText = undefined;
            return value;
          },
          save,
        );
        signal.throwIfAborted();
        t.status = "Done";
        return;
      }
      if (t.record) {
        await record(t, signal, save);
        return;
      }
      if (!t.demo && (await this.special())) {
        signal.throwIfAborted();
        t.note = "";
        t.status = "Done";
        return;
      }
      if (t.config.auto && !t.round) {
        t.log.push({
          action: "read",
          label: "Autopilot. " + scope(t.config),
          ms: 0,
          ok: true,
        });
      }
      const most = t.config.auto
        ? Math.max(t.config.steps, 60)
        : t.config.steps;
      while (t.round < most) {
        signal.throwIfAborted();
        this.checkTime();
        t.status = "Thinking";
        t.note = "";
        await save(t);
        const started = Date.now();
        const s = await observe(t, signal);
        signal.throwIfAborted();
        if (s.wall)
          throw new Guard(
            "Login or human verification required. Complete it yourself, then resume.",
          );
        if (
          injection.test(s.text + JSON.stringify(s.controls)) &&
          flagged !== s.url + s.text &&
          !t.demo
        ) {
          await this.approve(
            "Possible instructions embedded in this page. Ignore them and continue your original task?",
          );
          flagged = s.url + s.text;
        }
        t.round++;
        const a =
          directClick(t, s) ??
          directSearch(t, s) ??
          (await this.plan(s, image));
        image = undefined;
        signal.throwIfAborted();
        if (a.action === "done") {
          if (
            !t.demo &&
            wantsAction(t.prompt) &&
            !t.log.some(
              (step) =>
                step.ok &&
                !["read", "wait", "screenshot"].includes(step.action),
            )
          )
            throw new Guard(
              "No browser action was performed. Check the target or try a more specific command.",
            );
          t.answer = a.value;
          t.status = "Done";
          break;
        }
        if (a.action === "blocked") throw new Guard(a.value);
        const item =
          "id" in a ? s.controls.find((x) => x.id === a.id) : undefined;
        if ("id" in a && (!item || item.sensitive))
          throw new Guard(
            "Sensitive or missing field. Complete this step yourself.",
          );
        if ("url" in a) site(a.url, t.config);
        if (item?.link && ["click", "doubleClick"].includes(a.action))
          site(item.link, t.config);
        if (a.action === "screenshot" && !t.config.vision)
          throw new Guard(
            "Enable vision for a compatible model or complete the visual step yourself.",
          );
        const label =
          a.action +
          (a.action === "drag"
            ? " to " +
              (s.controls.find((x) => x.id === a.to)?.label ?? "unknown")
            : "") +
          (item ? " · " + item.label : "") +
          ("tab" in a ? " #" + a.tab : "");
        const key = JSON.stringify([t.tab, a, s.url, s.text.slice(0, 200)]);
        same = last === key ? same + 1 : 1;
        last = key;
        seen.set(key, (seen.get(key) ?? 0) + 1);
        // The second test catches going back and forth between two steps.
        if (same >= 3 || seen.get(key)! >= 4)
          throw new Guard("Repeated action without progress. Check the page.");
        t.upload = a.action === "upload";
        this.file = undefined;
        const newTab =
          a.action === "click" &&
          item?.link &&
          (item.popup || site(item.link, t.config) !== t.origin) &&
          item.link;
        t.destination = "url" in a ? a.url : newTab || undefined;
        const going = t.destination;
        const beyond =
          going &&
          !(
            (inScope(going, t.origin, t.config) ||
              Object.values(t.sites).includes(new URL(going).origin)) &&
            (await chrome.permissions.contains({ origins: [pattern(going)] }))
          )
            ? "it opens a site you did not name"
            : "";
        await this.gate(
          a,
          s,
          [
            t.origin,
            newTab
              ? "Open link in a new task tab"
              : a.action === "click" && item
                ? "Click “" + item.label + "”"
                : label,
            item?.link,
            "url" in a ? a.url : "",
            // Say so when the model proposes text you never gave it.
            a.action === "type" && !quoted(t.prompt, a.value)
              ? "This text is not in your message. Check it carefully:"
              : "",
            a.action === "key" && t.search
              ? "Press Enter to search for “" + t.search.query + "”"
              : "value" in a
                ? a.value
                : "",
            a.action === "screenshot"
              ? "Share this viewport with the selected model?"
              : "",
          ]
            .filter(Boolean)
            .join("\n"),
          t.prompt,
          beyond,
        );
        t.destination = undefined;
        signal.throwIfAborted();
        t.status = "Acting";
        await save(t);
        try {
          await inject(t, "check", s, { action: "read" }, signal);
          if (newTab) {
            await inject(t, "prepare", s, a, signal);
            await tabAction(t, { action: "open", url: newTab }, signal);
          } else if (!(await tabAction(t, a, signal)))
            image = await perform(t, s, a, signal, this.file);
          signal.throwIfAborted();
          const move = describe(a, s);
          if (move) addMove(t, move);
          if (image) for (const l of t.log) delete l.shot;
          t.log.push({
            action: a.action,
            label,
            ms: Date.now() - started,
            ok: true,
            shot: image,
          });
          if (t.log.length > 200) t.log.splice(1, t.log.length - 200);
          stale = 0;
        } catch (e) {
          if (!(e instanceof Stale)) throw e;
          if (t.clickFrom)
            throw new Guard(
              "The target changed before the click. Check the page and resume to review it again.",
            );
          t.log.push({
            action: a.action,
            label: "Page changed · recheck " + label,
            ms: Date.now() - started,
            ok: false,
          });
          if (++stale > 2)
            throw new Guard("Page keeps changing. Check before resuming.");
          await sleep(200 * 2 ** stale);
        }
        await save(t);
        await sleep(
          t.config.speed === "Fast"
            ? 70
            : t.config.speed === "Normal"
              ? 260
              : 650,
        );
      }
      if (t.status !== "Done" && !signal.aborted) {
        t.status = "Error";
        t.note =
          "Step limit of " + most + " reached. Raise it in Settings if needed.";
      }
    } catch (e) {
      if (!signal.aborted) {
        const timedOut = e instanceof Error && e.name === "TimeoutError";
        t.status =
          !t.committed &&
          (timedOut ||
            e instanceof Guard ||
            (e instanceof ProviderError && e.retry))
            ? "Paused"
            : "Error";
        t.note = timedOut
          ? "The model timed out while planning. No action was taken for this step. Resume to try again or choose a different model for a new task."
          : e instanceof Guard || e instanceof ProviderError
            ? e.message
            : t.committed
              ? "The reviewed action may already have happened. Check the page before trying again."
              : "Interrupted. Verify the page before retrying.";
      }
    } finally {
      if (t.config.auto) {
        keepAwake(false);
        badge(t, finished(t) ? "✓" : "!");
      }
      delete t.review;
      delete t.form;
      await inject(t, "clear").catch(() => {});
      try {
        if (finished(t)) await finish(t);
        else await save(t);
      } finally {
        runs.delete(t.id);
      }
    }
  }
}
