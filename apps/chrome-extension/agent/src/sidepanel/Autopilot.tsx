import { ShieldCheck, Zap } from "lucide-react";
import type { Config } from "../shared/types";
/** The one approval that replaces a question at every step. */
export function Autopilot({
  value,
  change,
}: {
  value: Config;
  change: (c: Config) => void;
}) {
  const set = (part: Partial<Config>) => change({ ...value, ...part });
  return (
    <div className="autopilot">
      <h2>How should I work?</h2>
      <div role="radiogroup" aria-label="How should I work?">
        <button
          role="radio"
          aria-checked={!value.auto}
          className="option choice"
          onClick={() => set({ auto: false })}
        >
          <ShieldCheck />
          <span>
            <b>Ask at each step</b>
            <small>You approve every click and value.</small>
          </span>
        </button>
        <button
          role="radio"
          aria-checked={value.auto}
          className="option choice"
          onClick={() => set({ auto: true })}
        >
          <Zap />
          <span>
            <b>Autopilot</b>
            <small>Pressing Run approves the whole task.</small>
          </span>
        </button>
      </div>
      {value.auto && (
        <>
          <label className="row">
            <input
              type="checkbox"
              checked={value.autoSave}
              onChange={(e) => set({ autoSave: e.target.checked })}
            />
            Save and submit without asking
          </label>
          <label>
            Stop after
            <select
              value={value.autoMinutes}
              onChange={(e) => set({ autoMinutes: Number(e.target.value) })}
            >
              {[...new Set([5, 10, 20, 45, 90, 180, value.autoMinutes])]
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n} value={n}>
                    {n} minutes
                  </option>
                ))}
            </select>
          </label>
          <label>
            Other sites it may use (optional)
            <input
              value={value.autoSites}
              placeholder="example.com, shop.example.com"
              onChange={(e) => set({ autoSites: e.target.value })}
            />
          </label>
          <small>
            It still asks before anything that spends money, publishes, sends a
            message, deletes, changes an account or accepts terms. Press Escape
            on the page to stop it at any time.
          </small>
        </>
      )}
    </div>
  );
}
