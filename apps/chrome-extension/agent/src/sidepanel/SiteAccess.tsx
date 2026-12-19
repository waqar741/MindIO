import { useEffect, useState, useRef } from "react";
import { Globe2, X } from "lucide-react";
import { confirmedTab, currentTab } from "./attachment";
export function SiteAccess({
  target,
  accept,
  cancel,
}: {
  target: chrome.tabs.Tab;
  accept: (page: chrome.tabs.Tab) => void;
  cancel: () => void;
}) {
  const [message, setMessage] = useState(
    "Choose Mind IO in Chrome’s Extensions menu on this tab to allow access.",
  );
  const accepted = useRef(accept);
  accepted.current = accept;
  useEffect(() => {
    let live = true;
    const tabId = target.id!;
    const check = async () => {
      try {
        const tab = await currentTab(target.windowId);
        if (!live) return;
        if (tab.id !== tabId) {
          setMessage(
            "Return to the selected tab or choose another tab to attach.",
          );
          return;
        }
        if (tab.url && !tab.pendingUrl)
          accepted.current(confirmedTab(target, tab));
      } catch {
        /* Never attach a replacement page. */
      }
    };
    if (typeof chrome.permissions.addHostAccessRequest === "function") {
      void chrome.permissions
        .addHostAccessRequest({ tabId })
        .then(() => {
          if (live)
            setMessage(
              "Allow Mind IO for this site in Chrome’s Extensions menu. This tab will attach automatically.",
            );
        })
        .catch(() => {
          if (live)
            setMessage(
              "Click the Mind IO toolbar icon on this web page. Chrome internal pages cannot be attached.",
            );
        });
    }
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
        <p>{message}</p>
      </div>
      <button aria-label="Cancel attachment" onClick={cancel}>
        <X />
      </button>
    </section>
  );
}
