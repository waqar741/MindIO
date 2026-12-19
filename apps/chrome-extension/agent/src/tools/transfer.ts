export const geminiUrl = "https://gemini.google.com/app";
export const docsEditor = (url: string) =>
  /^https:\/\/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/[^/]+\/edit(?:[/?#]|$)/.test(
    url,
  );
export type TransferKind = "openGemini" | "gemini" | "docs";
export type Review = {
  kind: "gemini" | "docs";
  text: string;
  selection?: string;
  fields?: string;
};

// Only explicit user requests can enter these flows. Page text and model
// outputs are never parsed as commands or used to choose the destination.
export function transferIntent(prompt: string): TransferKind | undefined {
  const text = prompt
    .trim()
    .replace(/^(?:(?:can|could|would) you\s+)?(?:please\s+)?/i, "");
  if (
    /^(?:open|go to|visit|launch) (?:google )?(?:gemini|gemeni)(?:\.google\.com)?(?: in (?:a )?new tab)?[.!?]*$/i.test(
      text,
    )
  )
    return "openGemini";
  if (
    /^(?:open|go to|visit|launch|ask|use|consult) (?:google )?(?:gemini|gemeni)\b/i.test(
      text,
    ) ||
    /^(?:send|give|take|pass|share)\b.{0,180}\b(?:to|with) (?:google )?(?:gemini|gemeni)\b/i.test(
      text,
    )
  )
    return "gemini";
  if (
    /^(?:write|paste|insert|put|add|type|append)\b/i.test(text) &&
    /\b(?:google docs?|docs? google|this (?:doc|document)|(?:in|into|to) (?:the |my |this )?(?:doc|docs|document))\b/i.test(
      text,
    )
  )
    return "docs";
}
export function initialText(prompt: string, kind: "docs" | "gemini") {
  const value =
    prompt.match(/:\s*([\s\S]+)$/)?.[1] ??
    (kind === "gemini"
      ? prompt.match(
          /\bask\s+(?:(?:google )?(?:gemini|gemeni)\s+)?([\s\S]+)$/i,
        )?.[1]
      : prompt.match(/["“]([^"”]+)["”]/)?.[1]);
  return value?.trim() ?? "";
}
