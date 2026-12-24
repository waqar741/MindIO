import { useEffect, useState } from "react";
import { Eraser } from "lucide-react";
import type { Config } from "../shared/types";
import { prune } from "../background/memory";
const mb = (n: number) =>
  n < 1048576
    ? Math.max(1, Math.round(n / 1024)) + " KB"
    : (n / 1048576).toFixed(1) + " MB";
const groups: [string, string, string][] = [
  ["past:", "Conversations", "conversations"],
  ["site:", "Learned form matches", "sites"],
  ["recipe:", "Automations", "automations"],
];
/** What is kept on this device, and how to clear each part. */
export function Memory({
  value,
  change,
}: {
  value: Config;
  change: (part: Partial<Config>) => void;
}) {
  const [parts, set] = useState<Record<string, { n: number; size: number }>>(
      {},
    ),
    [used, total] = useState(0),
    [ram, read] = useState<chrome.system.memory.MemoryInfo>(),
    [sure, ask] = useState("");
  async function refresh() {
    const all = await chrome.storage.local.get(null);
    set(
      Object.fromEntries(
        groups.map(([k]) => {
          const list = Object.entries(all).filter(([x]) => x.startsWith(k));
          return [k, { n: list.length, size: JSON.stringify(list).length }];
        }),
      ),
    );
    total(await chrome.storage.local.getBytesInUse(null));
    if (chrome.system?.memory) read(await chrome.system.memory.getInfo());
  }
  useEffect(() => void refresh(), []);
  return (
    <>
      <h2>Saved on this device</h2>
      {ram && (
        <small>
          This computer has {(ram.capacity / 1073741824).toFixed(0)} GB of
          memory, {(ram.availableCapacity / 1073741824).toFixed(1)} GB free now.
        </small>
      )}
      <small>Tykdo uses {mb(used)} of 10 MB of storage here.</small>
      {groups.map(([k, name, word]) => (
        <div className="row memoryRow" key={k}>
          <span className="grow">
            {name}
            <small>
              {parts[k]?.n ?? 0} {word} · {mb(parts[k]?.size ?? 0)}
            </small>
          </span>
          {k !== "past:" && !!parts[k]?.n && (
            <button
              className="secondaryButton"
              onClick={async () => {
                if (sure !== k) return ask(k);
                const all = await chrome.storage.local.get(null);
                await chrome.storage.local.remove(
                  Object.keys(all).filter((x) => x.startsWith(k)),
                );
                ask("");
                void refresh();
              }}
            >
              {sure === k ? "Clear for good" : "Clear"}
            </button>
          )}
        </div>
      ))}
      <label>
        Keep
        <select
          aria-label="Keep finished conversations for"
          value={value.keep}
          onChange={(e) => {
            change({ keep: Number(e.target.value) });
            ask("");
          }}
        >
          {[...new Set([7, 30, 90, 365, 0, value.keep])].map((n) => (
            <option key={n} value={n}>
              {n ? n + " days" : "As long as there is room"}
            </option>
          ))}
        </select>
      </label>
      <small>
        If this storage is nearly full, the oldest conversations are removed
        first. Automations and saved details are never removed for you.
      </small>
      <button
        className="secondaryButton"
        onClick={async () => {
          await prune(value.keep);
          void refresh();
        }}
        aria-label="Clean up now"
        title="Clean up now"
      >
        <Eraser />
        Clean
      </button>
    </>
  );
}
