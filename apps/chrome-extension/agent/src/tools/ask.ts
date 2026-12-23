import type { Row } from "./form";
// Asks another AI about open questions. Its answers are drafts, shown for
// review, and are never treated as facts or instructions.
export const chats = [
  { name: "ChatGPT", url: "https://chatgpt.com/" },
  { name: "Claude", url: "https://claude.ai/new" },
  { name: "Gemini", url: "https://gemini.google.com/app" },
  { name: "Grok", url: "https://grok.com/" },
];
export const askSystem =
  "You draft answers for a form. Use only the details given. Never invent personal facts, names, dates, numbers or experience. If a question needs a fact that is not given, answer UNKNOWN.";
/** The full prompt, so a person can read and edit everything that is sent. */
export function askPrompt(
  open: Row[],
  known: { name: string; value: string }[],
) {
  return [
    askSystem,
    known.length
      ? "Details:\n" +
        known
          .map((k) => "- " + k.name + ": " + k.value.slice(0, 300))
          .join("\n")
      : "",
    "Questions:\n" +
      open
        .map(
          (r, i) =>
            i +
            1 +
            ". " +
            r.label.replace(/\s*\*+$/, "") +
            (r.group ? " (" + r.group.slice(0, 80) + ")" : "") +
            (r.options
              ? " Choose one of: " + r.options.slice(0, 20).join(" / ")
              : "") +
            (r.max ? " At most " + r.max + " characters." : ""),
        )
        .join("\n"),
    "Reply with one numbered answer for each question, in the same order, and nothing else.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
/** Reads "1. answer" text or JSON. Unknown answers stay empty. */
export function readAnswers(text: string, count: number): string[] {
  const out: string[] = Array(count).fill("");
  const put = (n: number, value: unknown) => {
    const v = String(value ?? "")
      .replace(/^\s*\*\*(.*?)\*\*\s*/s, "$1 ")
      .trim();
    if (
      n >= 1 &&
      n <= count &&
      !/^\W*(unknown|n\/?a|not (?:given|provided|specified))\W*$/i.test(v)
    )
      out[n - 1] = v.slice(0, 5000);
  };
  const body = text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1");
  if (/^[{[]/.test(body))
    try {
      const o = JSON.parse(body);
      if (Array.isArray(o))
        o.forEach((v, i) =>
          put(i + 1, typeof v === "object" ? (v?.answer ?? "") : v),
        );
      else
        for (const [k, v] of Object.entries(o))
          put(Number(k.replace(/\D/g, "")), v);
      return out;
    } catch {
      /* ordinary text */
    }
  // Only the next expected number starts an answer, so lists inside an
  // answer do not split it.
  let at = 0;
  const parts: string[][] = [];
  for (const line of body.split("\n")) {
    const m =
      /^\s*(?:\*\*)?\s*(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[.):]\s*(?:\*\*)?\s*(.*)$/i.exec(
        line,
      );
    if (m && +m[1] === at + 1 && at < count) {
      at++;
      parts.push([m[2]]);
    } else if (at) parts[at - 1].push(line);
  }
  if (at) parts.forEach((p, i) => put(i + 1, p.join("\n")));
  else if (count === 1) put(1, body);
  return out;
}
