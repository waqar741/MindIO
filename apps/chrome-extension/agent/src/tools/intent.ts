import { transferIntent } from "./transfer";
import { formIntent } from "./form";
import { seoIntent } from "./seo";
import { readIntent } from "./read";
// Only the user's composer text can select browser mode. A command is
// still subject to the site's grant, task boundaries and action review.
function command(prompt: string) {
  return prompt
    .trim()
    .replace(/^(?:(?:can|could|would) you\s+)?(?:please\s+)?/i, "")
    .trim();
}
export function wantsAction(prompt: string) {
  const text = command(prompt);
  return [
    /^(?:(?:double|right)[ -]?)?click\s+\S|^tap\s+\S|^hover over\s+\S/i,
    /^(?:scroll (?:up|down|to)|go (?:back|forward|to)|navigate to|press (?:enter|tab|escape))\b/i,
    /^(?:open|create) (?:a |the )?(?:new )?(?:blank )?(?:tab|document|doc|form)\b/i,
    /^(?:close|duplicate|reload|refresh) (?:this |the |current )?(?:tab|page)\b/i,
    /^fill (?:out |in )?(?:this |the )?form\b|^search\s+\S/i,
    /^(?:type|enter|select|choose|drag) .{1,160} (?:in|into|on|from|to)\s+\S/i,
  ].some((pattern) => pattern.test(text));
}
export function browserIntent(prompt: string) {
  return (
    !!transferIntent(prompt) ||
    formIntent(prompt) ||
    seoIntent(prompt) ||
    wantsAction(prompt) ||
    readIntent(prompt) ||
    /^(?:summari[zs]e|read|describe|scan) (?:this|the current) (?:page|tab|website)\b/i.test(
      command(prompt),
    )
  );
}
// Match a literal single target only. Keep multi-step requests with the planner.
export function clickTarget(prompt: string) {
  const text = command(prompt)
    .replace(/[?.!]+$/, "")
    .trim();
  if (/^(?:open|create) (?:a |the )?(?:new )?blank doc(?:ument)?$/i.test(text))
    return "blank document";
  const m = /^(?:click|tap)\s+(?:on\s+)?(?:the\s+)?([^\n]{1,160})$/i.exec(text);
  if (!m) return;
  const target = m[1]
    .trim()
    .replace(/^(?:["“](.*)["”]|'(.+)')$/, (_, a, b) => a || b)
    .replace(/\s+/g, " ")
    .toLowerCase();
  if (
    /^blank doc(?:ument)?(?: (?:for|to) (?:opeing|opening|open|creating|create) (?:a )?(?:new )?(?:one|document|doc))?$/.test(
      target,
    )
  )
    return "blank document";
  if (
    !target ||
    /\b(?:then|and|or|after|before|if|unless|without|except|but|until|twice|again|don't|not|instead|to|for)\b|[;,\n]/.test(
      target,
    )
  )
    return;
  return target;
}
