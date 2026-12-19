import type { Snapshot } from "../content/page";
import type { Task } from "../shared/types";
import type { Action } from "./actions";
import { clickTarget } from "./intent";

export function directClick(t: Task, s: Snapshot): Action | undefined {
  if (t.demo || t.chat) return;
  const target = clickTarget(t.prompt);
  if (!target) return;
  const last = t.log.at(-1);
  if (last?.ok && last.action === "click") {
    // A click is evidence of dispatch. Only describe an editor if the URL
    // has actually transitioned to a Google Docs document.
    const editor =
      target === "blank document" &&
      t.clickFrom !== s.url &&
      /^https:\/\/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/[^/]+\/edit(?:[/?#]|$)/.test(
        s.url,
      );
    return {
      action: "done",
      value: editor
        ? "I clicked Blank document and the document editor opened."
        : "I clicked “" +
          last.label.replace(/^click · /, "") +
          "”." +
          (target === "blank document"
            ? " I couldn’t verify that a new document opened."
            : ""),
    };
  }
  const names = new Set([target]);
  if (target === "blank document") {
    for (const name of [
      "blank document template",
      "create a blank document",
      "create blank document",
      "blank document, template",
    ])
      names.add(name);
  }
  const eligible = s.controls.filter((c) => !c.sensitive && c.clickable);
  const match = (label: string) =>
    eligible.filter((c) => c.label.toLowerCase() === label);
  let matches = eligible.filter((c) => names.has(c.label.toLowerCase()));
  if (!matches.length && /^search (bar|box|field)$/.test(target))
    matches = s.controls.filter((c) => c.searchField && !c.sensitive);
  if (!matches.length && / (?:button|link|tile)$/.test(target))
    matches = match(target.replace(/ (?:button|link|tile)$/, ""));
  if (matches.length !== 1)
    return {
      action: "blocked",
      value: matches.length
        ? "I found more than one matching control. Make the intended target unique, then resume."
        : "I couldn’t find a clickable “" +
          target +
          "” on this page. Bring it into view and resume, or use the exact button label.",
    };
  t.clickFrom = s.url;
  return { action: "click", id: matches[0].id };
}
