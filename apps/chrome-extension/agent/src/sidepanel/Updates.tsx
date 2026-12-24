import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import {
  lookForUpdate,
  newer,
  offered,
  readUpdate,
  saveUpdate,
  updatePage,
  website,
  type Update,
} from "../shared/update";
const own = chrome.runtime.getManifest().version;
const store = !!chrome.runtime.getManifest().update_url;
const open = () => void chrome.tabs.create({ url: updatePage });
/** A card above the message box when a newer version is out. */
export function UpdateNote() {
  const [u, set] = useState<Update>({});
  useEffect(() => {
    const look = () => {
      if (!document.hidden) void lookForUpdate().then(set, () => {});
    };
    const changed = (c: Record<string, chrome.storage.StorageChange>) => {
      if (c.update) set((c.update.newValue as Update) ?? {});
    };
    look();
    document.addEventListener("visibilitychange", look);
    chrome.storage.local.onChanged.addListener(changed);
    return () => {
      document.removeEventListener("visibilitychange", look);
      chrome.storage.local.onChanged.removeListener(changed);
    };
  }, []);
  const version = store ? undefined : offered(u, own);
  if (!version) return null;
  return (
    <section className="glass access update" aria-label="New version">
      <Download />
      <div>
        <b role="status">Tykdo {version} is available</b>
        <p>You have {own}. Your chats and automations stay when you update.</p>
        <div className="row flex-wrap">
          <button
            className="primary"
            onClick={open}
            aria-label="Get the update"
            title="Get the update"
          >
            <Download />
            Update
          </button>
          <button
            className="secondaryButton"
            onClick={() => void saveUpdate({ hidden: version }).then(set)}
            aria-label="Not now"
            title="Not now"
          >
            <X />
            Later
          </button>
        </div>
      </div>
    </section>
  );
}
/** The same in Settings, with the switch. */
export function UpdateSettings() {
  const [off, set] = useState(false),
    [note, say] = useState(""),
    [ready, tell] = useState(false);
  useEffect(() => void readUpdate().then((u) => set(!!u.off)), []);
  return (
    <details>
      <summary>Version {own}</summary>
      {store ? (
        <small>Chrome updates Tykdo by itself.</small>
      ) : (
        <>
          <label className="row">
            <input
              type="checkbox"
              checked={!off}
              onChange={(e) => {
                set(!e.target.checked);
                void saveUpdate({ off: !e.target.checked });
              }}
            />
            Tell me about new versions
          </label>
          <small>
            Once a day, Tykdo reads the latest version number from{" "}
            {new URL(website).host}. Your chats, details and pages are not sent.
          </small>
          <button
            className="secondaryButton"
            onClick={async () => {
              say("Checking…");
              tell(false);
              const u = await lookForUpdate(true);
              const more = !u.failed && !!u.latest && newer(u.latest, own);
              tell(more);
              say(
                u.failed
                  ? "Could not reach the website. Try again later."
                  : more
                    ? `Tykdo ${u.latest} is available.`
                    : "You have the latest version.",
              );
            }}
          >
            Check now
          </button>
          {note && <small role="status">{note}</small>}
          {ready && (
            <button className="primary" onClick={open}>
              Get the update
            </button>
          )}
        </>
      )}
    </details>
  );
}
