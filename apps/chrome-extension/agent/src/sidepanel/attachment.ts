import { pattern } from "../shared/types";

export function sitePattern(raw: string) {
  const input = raw.trim();
  if (!input || /[\s*\\]/.test(input)) throw Error("Invalid site");
  const url = new URL(input.includes("://") ? input : "https://" + input);
  if (
    !/^https?:$/.test(url.protocol) ||
    url.username ||
    url.password ||
    !url.hostname ||
    url.hostname.endsWith(".") ||
    url.hostname.includes("*")
  )
    throw Error("Invalid site");
  return pattern(url.href);
}

export async function currentTab(windowId?: number) {
  const [page] = await chrome.tabs.query({
    active: true,
    ...(windowId === undefined ? { currentWindow: true } : { windowId }),
  });
  if (!page?.id) throw Error("Choose a web page in this window and try again.");
  if (page.url && !/^https?:\/\//i.test(page.url)) {
    throw Error(
      "Chrome internal pages cannot be attached. Switch to a website.",
    );
  }
  return page;
}

export function confirmedTab(
  expected: chrome.tabs.Tab,
  current: chrome.tabs.Tab,
  requested?: string,
) {
  if (current.id !== expected.id || current.windowId !== expected.windowId) {
    throw Error(
      "You changed tabs. Click Attach current tab on the page you want.",
    );
  }
  if (
    !current.url ||
    current.pendingUrl ||
    (requested && sitePattern(current.url) !== requested)
  ) {
    throw Error(
      "Site access doesn’t match the active page. Check its address and try again.",
    );
  }
  return current;
}
