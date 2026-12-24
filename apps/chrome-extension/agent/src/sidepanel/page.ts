import { useEffect, useState } from "react";
// The page beside this panel. Knowing its address needs access to the site:
// from the toolbar click, from Chrome's prompt for one site, or from the
// person allowing every site once. Nothing here reads what is on a page.
export const everywhere = ["https://*/*", "http://*/*"];
export const noPage =
  "Chrome does not let any extension use this page. Open a website, then ask again.";
export type Page = {
  kind: "web" | "locked" | "internal";
  tab: chrome.tabs.Tab;
};
/** Chrome's words for a page that no permission can open. */
export const closed = (message: string) =>
  /cannot access an? [a-z-]+:\/\/ url|gallery cannot be scripted/i.test(
    message,
  );
export const everySite = () =>
  chrome.permissions.contains({ origins: everywhere });
export async function look(tab: chrome.tabs.Tab): Promise<Page> {
  const is = (kind: Page["kind"]) => ({ kind, tab });
  if (tab.url) return is(/^https?:\/\//i.test(tab.url) ? "web" : "internal");
  if (await everySite()) return is("internal");
  // Without access this never runs, and Chrome's refusal says which kind of
  // page it is. Set to "on click", Chrome keeps it waiting instead.
  const refusal = await Promise.race([
    chrome.scripting
      .executeScript({ target: { tabId: tab.id! }, func: () => 0 })
      .then(
        () => "",
        (e) => (e instanceof Error ? e.message : ""),
      ),
    new Promise<string>((done) => setTimeout(done, 500, "")),
  ]);
  return is(closed(refusal) ? "internal" : "locked");
}
/** Follows the tab that this panel belongs to, through every page it opens. */
export function usePage(tabId?: number) {
  const [page, set] = useState<Page>();
  useEffect(() => {
    if (tabId === undefined) return;
    let seq = 0;
    const read = async () => {
      const turn = ++seq;
      const next = await chrome.tabs
        .get(tabId)
        .then(look)
        .catch(() => undefined);
      if (turn === seq) set(next);
    };
    const updated = (id: number) => {
      if (id === tabId) void read();
    };
    const granted = () => void read();
    void read();
    chrome.tabs.onUpdated.addListener(updated);
    chrome.permissions.onAdded.addListener(granted);
    chrome.permissions.onRemoved.addListener(granted);
    return () => {
      seq = NaN;
      chrome.tabs.onUpdated.removeListener(updated);
      chrome.permissions.onAdded.removeListener(granted);
      chrome.permissions.onRemoved.removeListener(granted);
    };
  }, [tabId]);
  return page;
}
/** Whether every site is allowed. Undefined until Chrome has answered. */
export function useEverySite() {
  const [on, set] = useState<boolean>();
  useEffect(() => {
    const read = () => void everySite().then(set);
    read();
    chrome.permissions.onAdded.addListener(read);
    chrome.permissions.onRemoved.addListener(read);
    return () => {
      chrome.permissions.onAdded.removeListener(read);
      chrome.permissions.onRemoved.removeListener(read);
    };
  }, []);
  return on;
}
