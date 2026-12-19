import { useEffect, useState } from "react";
import {
  Check,
  ChevronRight,
  Settings2,
  RefreshCw,
  Zap,
  Lock,
  Cloud,
} from "lucide-react";
import { type Config, pattern } from "../shared/types";
import { ensureSites } from "./grants";
import { models } from "../providers/models";
import { ProviderError } from "../providers/chat";
import { remote } from "../providers/registry";
export const levels = ["Low", "Medium", "High", "Max"];
export function ModelPicker({
  detail,
  openModels,
  value,
  change,
  settings,
  close,
}: {
  detail: boolean;
  openModels: () => void;
  value: Config;
  change: (v: Config) => void;
  settings: () => void;
  close: () => void;
}) {
  const [ids, list] = useState<string[]>([]),
    [message, note] = useState(""),
    [busy, setBusy] = useState(false),
    [effort, set] = useState(value.effort);
  const load = async (ask = false) => {
    setBusy(true);
    try {
      const p = { origins: [pattern(value.base)] };
      if (
        !(await (ask ? ensureSites(p.origins) : chrome.permissions.contains(p)))
      ) {
        note("Select refresh to list available models.");
        return;
      }
      const names = await models(value);
      list(names);
      note(names.length ? "" : "No models found.");
    } catch (e) {
      note(
        e instanceof ProviderError
          ? e.message
          : "Could not list models. Check your connection.",
      );
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!detail && !remote(value)) void load();
  }, []);
  const options = [...new Set([value.model, ...ids])];
  if (detail)
    return (
      <div className="effort">
        <Zap size={17} />
        <div>
          <b>{levels[effort]}</b>
          <button
            className="detailModel"
            title="Reply detail limits answer length"
            onClick={openModels}
          >
            {value.model}
            <ChevronRight />
          </button>
        </div>
        <div className="track">
          <div style={{ width: (effort * 100) / 3 + "%" }} />
          {levels.map((l, i) => (
            <i key={l} style={{ left: (i * 100) / 3 + "%" }} />
          ))}
          <input
            type="range"
            aria-label="Reply detail"
            aria-valuetext={levels[effort]}
            min={0}
            max={3}
            step={1}
            value={effort}
            onChange={(e) => {
              set(+e.target.value);
              change({ ...value, effort: +e.target.value });
            }}
          />
        </div>
      </div>
    );
  return (
    <>
      <div className="row providerTitle">
        {remote(value) ? <Cloud /> : <Lock />}
        <b>{value.provider}</b>
        <button
          title="Refresh models"
          aria-label="Refresh models"
          disabled={busy}
          onClick={() => load(true)}
        >
          <RefreshCw className={busy ? "spin" : ""} />
        </button>
      </div>
      <div className="options">
        {options.map((m) => (
          <button
            key={m}
            className="option"
            onClick={() => {
              change({ ...value, effort, model: m });
              close();
            }}
          >
            <span className="truncate">{m}</span>
            {m === value.model && <Check />}
          </button>
        ))}
      </div>
      {message && <small className="hint">{message}</small>}
      <button className="option more" onClick={settings}>
        <Settings2 />
        Provider settings
        <ChevronRight />
      </button>
    </>
  );
}
