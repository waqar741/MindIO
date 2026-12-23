import { readPage } from "../content/read";
import type { Task } from "../shared/types";
import { Guard, injection } from "../tools/actions";
import { questions } from "../tools/form";
import {
  absent,
  passages,
  readIntent,
  readSystem,
  unseen,
  wantsLinks,
  wantsRequired,
} from "../tools/read";
import { compact } from "../providers/registry";
import { observe } from "./control";
import { replyLanguage } from "./language";
import { owned } from "./tabs";
export type Answer = (q: {
  system: string;
  prompt: string;
  maxTokens: number;
}) => Promise<{ text: string; truncated?: boolean }>;
const plain = (x: string) => x.replace(/[*_`[\]<>\\|]/g, "");
/**
 * One look at the page and one answer. False means that the page does not
 * hold the answer and the planner may look further.
 */
export async function runRead(
  t: Task,
  answer: Answer,
  save: (t: Task) => Promise<void>,
  signal: AbortSignal,
) {
  const started = Date.now();
  t.note = "Reading the page…";
  await save(t);
  const s = await observe(t, signal);
  if (s.wall)
    throw new Guard(
      "Login or human verification required. Complete it yourself, then resume.",
    );
  if (wantsRequired(t.prompt)) {
    // The page itself says this, so no model is needed.
    const { rows } = questions(s);
    const must = rows.filter((r) => r.required);
    if (rows.length) {
      t.answer = must.length
        ? `**${must.length} of ${rows.length} fields are marked as required:**\n\n` +
          must.map((r) => "- " + plain(r.label)).join("\n") +
          "\n\nThe website may still ask for others when you send the form."
        : `None of the ${rows.length} fields is marked as required. The website may still ask for some when you send the form.`;
      return true;
    }
  }
  await owned(t, t.tab);
  const [r] = await chrome.scripting.executeScript({
    target: { tabId: t.tab },
    func: readPage,
    args: [t.origin],
  });
  signal.throwIfAborted();
  const page = r?.result;
  if (!page) throw new Guard("The page changed while it was read. Try again.");
  // What is written in boxes is not part of the page text. Passwords and card
  // fields are never read.
  const written = s.controls
    .filter((c) => !c.sensitive && c.field?.value && c.field.kind !== "radio")
    .map((c) => c.label + ": " + c.field!.value)
    .join("\n")
    .slice(0, 20000);
  const source = [
    page.text,
    // Frames of the same site are only in the other reading.
    page.text.length < 200 && s.text.trim().length > page.text.length * 1.5
      ? s.text
      : "",
    written && "Filled in on the page:\n" + written,
  ]
    .filter(Boolean)
    .join("\n");
  if (source.trim().length < 5) {
    if (!readIntent(t.prompt)) return false;
    throw new Guard(
      "This page has no text to read. It may be a picture, a map or a file view.",
    );
  }
  const links = wantsLinks(t.prompt)
    ? page.links
        .map((l) => l.name + " (" + l.to + ")")
        .join("\n")
        .slice(0, 2500)
    : "";
  const maxTokens = [300, 450, 700, 1200][t.config.effort] ?? 700;
  // Reading is most of the wait on a computer without a graphics card.
  const room = Math.max(
    1000,
    Math.min(
      compact(t.config) ? 7000 : 40000,
      (t.config.context - maxTokens - 500) * 2.5,
    ) -
      links.length -
      t.prompt.length,
  );
  const { text, share } = passages(source, t.prompt, room);
  const part = share < 0.98 || page.cut;
  t.log.push({
    action: "read",
    label: part
      ? "Read the most relevant " +
        Math.max(1, Math.round(share * 100)) +
        "% of a long page"
      : "Read the page",
    ms: Date.now() - started,
    ok: true,
  });
  t.note = "";
  await save(t);
  const reply = await answer({
    system: readSystem + " " + replyLanguage(t.config.language),
    prompt:
      "Page title: " +
      page.title +
      "\nPage text:\n" +
      text +
      (links ? "\n\nLinks on the page:\n" + links : "") +
      "\n\nQuestion about this page: " +
      t.prompt,
    maxTokens,
  });
  signal.throwIfAborted();
  const body = reply.text.trim();
  if (!body || body.toUpperCase().includes(absent)) {
    if (!readIntent(t.prompt)) {
      t.answer = "";
      return false;
    }
    if (links) {
      // Which link matters is a judgement. Without one, show what is there.
      t.answer =
        "The model could not pick the most important ones. These are the first links on the page:\n\n" +
        page.links
          .slice(0, 15)
          .map((l) => "- " + plain(l.name) + ": " + plain(l.to))
          .join("\n");
      return true;
    }
    t.answer = part
      ? "I found no answer in the part of this long page that I read. Ask about a more exact word from the page."
      : "This page doesn’t say.";
    return true;
  }
  const notes = [];
  const odd = unseen(
    body,
    source + "\n" + links + "\n" + t.prompt + "\n" + page.title,
  );
  if (odd.length)
    notes.push(
      `Check ${odd.length > 1 ? "these numbers" : "this number"}: ${odd.join(", ")}. I can’t find ${odd.length > 1 ? "them" : "it"} on the page.`,
    );
  if (part)
    notes.push(
      `This page is long. I read the ${Math.max(1, Math.round(share * 100))}% that fits your question best.`,
    );
  if (injection.test(text))
    notes.push(
      "This page contains text that looks like instructions for an AI. I did not follow it.",
    );
  t.answer =
    body +
    (notes.length ? "\n\n" + notes.map((n) => "*" + n + "*").join("\n\n") : "");
  t.truncated = reply.truncated;
  return true;
}
