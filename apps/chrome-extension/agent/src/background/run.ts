import { directSearch } from "../tools/search";
import { directClick } from "../tools/click";
import { wantsAction } from "../tools/intent";
import { chatInstructions, replyLanguage } from "./language";
import { Context } from "../tools/context";
import { getKey } from "../providers/vault";
import { resilient } from "../providers/models";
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
  type Upload,
  type Task,
  finished,
} from "../shared/types";
import type { Snapshot } from "../content/page";
import { inject, observe, perform, sleep, Stale } from "./control";
import { setup, tabAction } from "./tabs";
import { runTransfer } from "./transfer";
import { runForm, saved as savedName } from "./form";
import { formIntent, quoted } from "../tools/form";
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
}
async function persist(t: Task) {
  if (!t.config.history) return;
  const { config, log, ...fields } = t;
  await chrome.storage.local.set({
    ["past:" + t.id]: {
      ...fields,
      config: { ...config, allow: "", block: "" },
      log: log.map(({ shot, ...l }) => l),
      tabs: [],
      opened: [],
      tab: -1,
      group: -1,
      sites: {},
    },
  });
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
      let key = "";
      try {
        key = await getKey(c);
      } catch {
        throw new Guard("Unlock the provider key in Settings.");
      }
      let last = 0,
        lastCheckpoint = 0;
      const r = await resilient()(
        c,
        key,
        { prompt, history, system, maxTokens },
        AbortSignal.any([signal, AbortSignal.timeout(120000)]),
        (chunk) => {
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
      );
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
      t.cost = (t.input * c.inputRate + t.output * c.outputRate) / 1e6;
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
  async approve(note: string) {
    const t = this.t;
    this.abort.signal.throwIfAborted();
    t.approval = crypto.randomUUID();
    t.note = note;
    t.status = "Waiting";
    const ok = await new Promise<boolean>((resolve) => {
      this.resolve = resolve;
      void save(t);
    });
    this.resolve = undefined;
    t.approval = undefined;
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
    let key = "";
    try {
      key = await getKey(c);
    } catch {
      throw new Guard("Unlock your API key in Settings.");
    }
    const r = await resilient()(
      c,
      key,
      q,
      AbortSignal.any([
        this.abort.signal,
        AbortSignal.timeout(remote(c) ? 90000 : 240000),
      ]),
      () => {},
    );
    this.abort.signal.throwIfAborted();
    t.input += r.input;
    t.output += r.output;
    t.inference += Date.now() - start;
    t.cost += (r.input * c.inputRate + r.output * c.outputRate) / 1e6;
    return r.text;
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
      const estimate =
        ((new TextEncoder().encode(instructions + prompt).length +
          1200 +
          (image ? 4000 : 0)) *
          c.inputRate +
          768 * c.outputRate) /
        1e6;
      if (remote(c) && estimate + t.cost > c.limit)
        throw new Guard("Estimated request exceeds the remaining budget.");
      let key = "";
      try {
        key = await getKey(c);
      } catch {
        throw new Guard("Unlock your API key in Settings.");
      }
      let partial = "",
        lastSave = 0;
      const r = await resilient()(
        c,
        key,
        {
          system: instructions,
          prompt: prompt + (i ? "\nReturn one valid action only." : ""),
          tool,
          image,
          ...(c.provider === "Ollama"
            ? { schema: actionSchema(s, t.tabs) }
            : {}),
        },
        AbortSignal.any([
          signal,
          AbortSignal.timeout(remote(c) ? 90000 : 240000),
        ]),
        (chunk) => {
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
      );
      t.answer = "";
      t.input += r.input;
      t.output += r.output;
      t.inference += Date.now() - start;
      t.cost += (r.input * c.inputRate + r.output * c.outputRate) / 1e6;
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
  async start() {
    const t = this.t,
      signal = this.abort.signal;
    runs.set(t.id, this);
    let last = "",
      same = 0,
      stale = 0,
      image: string | undefined,
      flagged = "";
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
      if (!t.demo && formIntent(t.prompt)) {
        const saved = (await chrome.storage.local.get("details")).details;
        await runForm(
          t,
          [
            { name: "Your message", text: t.prompt },
            ...(this.details ? [this.details] : []),
            ...(typeof saved === "string" && saved.trim()
              ? [{ name: savedName, text: saved }]
              : []),
          ],
          {
            signal,
            save,
            ask: (q) => this.structured(q),
            approve: (note) => this.approve(note),
            review: async (note) => {
              this.fills = undefined;
              await this.approve(note);
              return this.fills ?? [];
            },
          },
        );
        signal.throwIfAborted();
        t.note = "";
        t.status = "Done";
        return;
      }
      while (t.round < t.config.steps) {
        signal.throwIfAborted();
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
        if (same >= 3)
          throw new Guard("Repeated action without progress. Check the page.");
        t.upload = a.action === "upload";
        this.file = undefined;
        const newTab =
          a.action === "click" &&
          item?.link &&
          (item.popup || site(item.link, t.config) !== t.origin) &&
          item.link;
        t.destination = "url" in a ? a.url : newTab || undefined;
        if ("id" in a && needsReview(a)) {
          await inject(t, "preview", s, a, signal).catch(() => {});
          signal.throwIfAborted();
        }
        if (needsReview(a))
          await this.approve(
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
          if (image) for (const l of t.log) delete l.shot;
          t.log.push({
            action: a.action,
            label,
            ms: Date.now() - started,
            ok: true,
            shot: image,
          });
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
        t.note = "Step limit reached.";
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
