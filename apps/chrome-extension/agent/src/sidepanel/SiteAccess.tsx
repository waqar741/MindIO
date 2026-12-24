import { useEffect, useRef, useState } from "react";
import { Check, Globe2, MousePointerClick, Share2, X } from "lucide-react";
import { confirmedTab, currentTab } from "./attachment";
import { ensureSites } from "./grants";
import { everywhere, useEverySite } from "./page";
/** Shown when a page is needed and Chrome has not given access to it yet. */
export function SiteAccess({
  target,
  accept,
  cancel,
}: {
  target: chrome.tabs.Tab;
  accept: (page: chrome.tabs.Tab) => void;
  cancel: () => void;
}) {
  const [message, setMessage] = useState(""),
    [single, only] = useState(false);
  const accepted = useRef(accept);
  accepted.current = accept;
  useEffect(() => {
    let live = true;
    const tabId = target.id!;
    const check = async () => {
      try {
        const tab = await currentTab(target.windowId);
        if (!live) return;
        if (tab.id !== tabId)
          return setMessage("Return to the tab you want to use.");
        setMessage("");
        if (tab.url && !tab.pendingUrl)
          accepted.current(confirmedTab(target, tab));
      } catch {
        /* Never attach a replacement page. */
      }
    };
    if (typeof chrome.permissions.addHostAccessRequest === "function")
      void chrome.permissions.addHostAccessRequest({ tabId }).catch(() => {});
    chrome.permissions.onAdded.addListener(check);
    const timer = setInterval(check, 900);
    return () => {
      live = false;
      clearInterval(timer);
      chrome.permissions.onAdded.removeListener(check);
      if (typeof chrome.permissions.removeHostAccessRequest === "function")
        void chrome.permissions
          .removeHostAccessRequest({ tabId })
          .catch(() => {});
    };
  }, [target]);
  return (
    <section className="access" aria-label="Site access">
      <Globe2 />
      <div>
        <b>Allow access to this tab</b>
        <p>
          {message ||
            (single
              ? "Click the Tykdo icon in Chrome’s toolbar. It then works on this page only."
              : "Allow every site once. Tykdo reads a page only when you ask about it.")}
        </p>
        <div className="row flex-wrap">
          <button
            className="primary"
            onClick={() => void ensureSites(everywhere).catch(() => {})}
            aria-label="Allow every site"
            title="Allow every site"
          >
            <Check />
            Allow
          </button>
          {!single && (
            <button
              className="secondaryButton"
              onClick={() => only(true)}
              aria-label="Only this page"
              title="Only this page"
            >
              <MousePointerClick />
              Once
            </button>
          )}
        </div>
      </div>
      <button aria-label="Cancel attachment" onClick={cancel}>
        <X />
      </button>
    </section>
  );
}
/** Offered once on the first screen. Settings has the same switch. */
export function EverySite() {
  const on = useEverySite(),
    [asked, know] = useState(true);
  useEffect(
    () =>
      void chrome.storage.local
        .get(["sitesAsked", "settings", "setup"])
        .then((v) => know(!!v.sitesAsked || !(v.settings || v.setup))),
    [],
  );
  if (on !== false || asked) return null;
  const done = () => {
    void chrome.storage.local.set({ sitesAsked: true });
    know(true);
  };
  return (
    <section className="access" aria-label="Use any page">
      <Globe2 />
      <div>
        <b>Use any page</b>
        <p>
          Allow every site once. Tykdo reads a page only when you ask about it.
        </p>
        <div className="row flex-wrap">
          <button
            className="primary"
            onClick={() =>
              void ensureSites(everywhere)
                .then((ok) => ok && done())
                .catch(() => {})
            }
            aria-label="Allow every site"
            title="Allow every site"
          >
            <Check />
            Allow
          </button>
          <button
            className="secondaryButton"
            onClick={done}
            aria-label="Ask for each site"
            title="Ask for each site"
          >
            <X />
            Skip
          </button>
        </div>
      </div>
    </section>
  );
}
/** Asked once for each online service, before page text first goes there. */
export function ShareAccess({
  site,
  service,
  accept,
  cancel,
}: {
  site: string;
  service: string;
  accept: () => void;
  cancel: () => void;
}) {
  return (
    <section className="access" aria-label="Share page text">
      <Share2 />
      <div>
        <b>Send page text to {service}?</b>
        <p>
          Now {site}, and later any page you ask about. Undo it in Settings.
        </p>
        <div className="row flex-wrap">
          <button
            className="primary"
            onClick={accept}
            aria-label="Allow and send"
            title="Allow and send"
          >
            <Check />
            Allow
          </button>
          <button className="secondaryButton" onClick={cancel}>
            <X />
            Cancel
          </button>
        </div>
      </div>
    </section>
  );
}
