import type { Snapshot } from "../content/page";
import type { Task } from "../shared/types";
import type { Action } from "./actions";

// Small models sometimes reply "done" before searching. A literal, single
// search has a deterministic plan. It still goes through the usual approvals.
export function directSearch(t: Task, s: Snapshot): Action | undefined {
  if (t.demo || t.chat) return;
  if (!t.search) {
    if (t.log.length) return;
    const match = /^(?:please\s+)?search(?:\s+for)?\s+(.{1,200})$/i.exec(
      t.prompt.trim(),
    );
    if (!match) return;
    const query = match[1].trim().replace(/^["“](.*)["”]$/, "$1");
    if (
      !query ||
      /\b(?:then|and|do not|don't|without|search bar|search box|enter|type|click|submit|open|navigate)\b|[;\n]/i.test(
        query,
      )
    )
      return;
    const targets = s.controls.filter((x) => x.searchField && !x.sensitive);
    if (targets.length !== 1) return;
    t.search = {
      id: targets[0].id,
      query,
      url: s.url,
      label: targets[0].label,
    };
  }
  const { id, query, label, url } = t.search;
  if (t.log.some((step) => !step.ok))
    return {
      action: "blocked",
      value: "The search field changed. Check the page before trying again.",
    };
  if (!t.log.length) return { action: "type", id, value: query };
  if (t.log.length === 1) {
    if (
      s.url !== url ||
      !s.controls.some(
        (x) =>
          x.id === id && x.searchField && !x.sensitive && x.label === label,
      )
    )
      return {
        action: "blocked",
        value:
          "The page changed after typing. Check the search field before submitting.",
      };
    return { action: "key", id, value: "Enter" };
  }
  return {
    action: "done",
    value: "I entered your query in the search field and pressed Enter.",
  };
}
