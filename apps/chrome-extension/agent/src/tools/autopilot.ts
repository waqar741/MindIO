import type { Control, Snapshot } from "../content/page";
import type { Config } from "../shared/types";
import type { Action } from "./actions";
import { quoted } from "./form";
// Decides, in code, which steps Autopilot may take without asking. A model or
// a web page can never widen this. Anything unclear is asked.
export type Verdict = { go: boolean; why?: string };
const stops: [RegExp, string][] = [
  [
    /\b(pay|payment|buy|purchase|order now|place (?:my |your )?order|complete (?:my |your )?order|check ?out|donate|transfer|withdraw|deposit|add funds|top ?up|subscribe|upgrade|renew|book now|bid|budget|billing|refund)\b/i,
    "it involves money",
  ],
  [
    /\b(publish(?:es|ed)?|go live|launch|boost|promote|turn on|activate|schedule|deploy|release)\b/i,
    "it makes something live",
  ],
  [
    /\b(send|post|tweet|share|reply|comment|message|email (?:it|this|them|now)|invite|call now|broadcast)\b/i,
    "other people will see it",
  ],
  [
    /\b(delete|remove|discard|erase|trash|archive|reset|clear all|wipe|deactivate|disable|terminate|unpublish|cancel (?:my |your |the )?(?:order|plan|account|subscription|membership|booking)|revoke|close (?:my |your )?account|empty)\b/i,
    "it removes or undoes something",
  ],
  [
    /\b(log ?out|sign ?out|log ?in|sign ?in|password|passkey|two.?factor|2fa|api key|token|permissions?|add (?:user|member|people)|make (?:admin|owner)|authori[sz]e|grant|allow access|connect (?:account|with)|install|uninstall|merge|transfer ownership)\b/i,
    "it changes access or an account",
  ],
  [
    /\b(agree|accept|consent|i certify|sign (?:here|now|document)|e-?sign|declare)\b/i,
    "it is an agreement only you can make",
  ],
];
const saves =
  /\b(save|submit|update|apply|register|create|add|finish|done|complete|confirm|ok|yes|continue|next|proceed|upload|import|enroll|sign up|request|book)\b/i;
const moneyField =
  /\b(budgets?|bids?|amount|spend(?:ing)?|credit limit|iban|account (?:no|number))\b/i;
const writes =
  /\b(write|draft|compose|generate|suggest|improve|rewrite|optimi[sz]e|seo|summari[sz]e|translate|describe|come up with|create (?:a |an |some )?(?:title|headline|caption|description|text|copy|post|ad))\b/i;
/** Words on a control that always need the person. */
export function stopFor(text: string) {
  return stops.find(([words]) => words.test(text))?.[1];
}
const roles =
  /^(link|a|tab|menuitem|menuitemradio|menuitemcheckbox|option|treeitem|summary|radio|checkbox|switch|combobox|select|textbox|searchbox|text|textarea|listbox)$/i;
/** True when a press is likely to store or send what is on the page. */
export function commits(c: Control) {
  return !!c.submits || (!roles.test(c.role) && saves.test(c.label));
}
function commandAddress(url: string) {
  let path = url;
  try {
    const u = new URL(url);
    path = decodeURIComponent(u.pathname + u.search);
  } catch {
    /* test it as written */
  }
  return /\b(delete|remove|log ?out|sign ?out|unsubscribe|destroy|cancel|confirm|purchase|pay|publish)\b/i.test(
    path.replace(/[-_/=&?.+]/g, " "),
  );
}
export function decide(
  a: Action,
  item: Control | undefined,
  s: Pick<Snapshot, "lang">,
  c: Config,
  prompt: string,
  local: boolean,
): Verdict {
  const no = (why: string) => ({ go: false, why });
  if (!c.auto) return { go: false };
  switch (a.action) {
    case "upload":
      return no("you choose the file");
    case "screenshot":
      return local ? { go: true } : no("it sends a picture of this page");
    case "close":
    case "duplicate":
    case "reload":
    case "back":
    case "forward":
      return { go: true };
    case "navigate":
    case "open": // The caller also checks that the site is in scope.
      return commandAddress(a.url)
        ? no("this address looks like a command")
        : { go: true };
  }
  if (!("id" in a)) return { go: true };
  if (!item) return no("the target is unclear");
  const words = [item.label, item.field?.group ?? ""].join(" ");
  if (a.action === "type" || a.action === "select") {
    if (moneyField.test(words)) return no("it sets an amount of money");
    if (a.action === "type" && !quoted(prompt, a.value) && !writes.test(prompt))
      return no("this text is not in your message");
    return { go: true };
  }
  if (a.action === "key") {
    if (a.value !== "Enter" || item.searchField) return { go: true };
    return c.autoSave ? { go: true } : no("Enter may submit this form");
  }
  if (a.action === "drag") return no("moving items can’t be checked first");
  if (a.action === "rightClick") return { go: true };
  if (item.link) {
    // An article may be called "How to delete a page". Only short names are
    // likely to be commands, but the address is always checked.
    const command = item.label.split(/\s+/).length <= 4 ? item.label : "";
    const why =
      stopFor(command) ??
      (commandAddress(item.link)
        ? "this link looks like a command"
        : undefined);
    return why ? no(why) : { go: true };
  }
  const why = stopFor(item.label);
  if (why) return no(why);
  // The word list is English. A button it cannot read is not assumed safe.
  const button = !roles.test(item.role);
  if (
    button &&
    (/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(
      item.label,
    ) ||
      (s.lang && !/^en\b/i.test(s.lang)))
  )
    return no("I can’t check this button’s language");
  if (button && (!/\p{L}{2}/u.test(item.label) || /^button$/i.test(item.label)))
    return no("this button has no readable name");
  if (commits(item) && !c.autoSave) return no("it may save or submit");
  return { go: true };
}
const list = (text: string) =>
  text
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((x) => x.replace(/^https?:\/\//, "").replace(/\/.*$/, ""));
/** Sites Autopilot may move to without asking. */
export function inScope(url: string, start: string, c: Config) {
  try {
    const u = new URL(url);
    if (u.origin === start) return true;
    return (
      u.protocol === "https:" &&
      list(c.autoSites).some(
        (x) => u.hostname === x || u.hostname.endsWith("." + x),
      )
    );
  } catch {
    return false;
  }
}
export const autoPatterns = (c: Config) =>
  c.auto
    ? list(c.autoSites)
        .filter((x) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(x))
        .map((x) => "https://" + x + "/*")
    : [];
/** Plain summary of what one approval covers. */
export const scope = (c: Config) =>
  "Fills, clicks and moves around by itself for up to " +
  c.autoMinutes +
  (c.autoMinutes === 1 ? " minute" : " minutes") +
  (c.autoSave ? ", and saves or submits." : ". Asks before saving.");
