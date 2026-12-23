import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { pattern, type Recipe } from "../shared/types";
import {
  dropPlan,
  nextRun,
  planKey,
  savePlan,
  type Every,
  type Plan,
} from "../shared/plan";
import { ensureSites } from "./grants";
const when = (n: number) =>
  new Date(n).toLocaleString([], {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
/** Runs one automation by itself while Chrome is open. */
export function Schedule({ recipe }: { recipe: Recipe }) {
  const [plan, keep] = useState<Plan>(),
    [every, often] = useState<Every | "">(""),
    [at, time] = useState("09:00"),
    [day, on] = useState(1),
    [save, may] = useState(false),
    [open, unfold] = useState(false),
    [note, say] = useState("");
  const key = planKey(recipe.id);
  useEffect(() => {
    const load = (p?: Plan) => {
      keep(p);
      if (!p) return;
      unfold(true);
      often(p.every);
      time(p.at);
      on(p.day);
      may(p.save);
    };
    void chrome.storage.local.get(key).then((v) => load(v[key] as Plan));
    const changed = (c: Record<string, chrome.storage.StorageChange>) => {
      if (c[key]) keep(c[key].newValue as Plan | undefined);
    };
    chrome.storage.local.onChanged.addListener(changed);
    return () => chrome.storage.local.onChanged.removeListener(changed);
  }, [key]);
  async function store() {
    if (!every) {
      await dropPlan(recipe.id);
      return say("It no longer runs by itself.");
    }
    if (!/^\d\d:\d\d$/.test(at)) return say("Choose a time.");
    if (!(await ensureSites([pattern(new URL(recipe.url).origin)])))
      return say("Chrome needs access to this site.");
    await savePlan({ id: recipe.id, every, at, day, save, last: plan?.last });
    say("");
  }
  return (
    <details open={open} onToggle={(e) => unfold(e.currentTarget.open)}>
      <summary>Run by itself</summary>
      <label>
        How often
        <select
          value={every}
          onChange={(e) => often(e.target.value as Every | "")}
        >
          <option value="">Never</option>
          <option value="hour">Every hour</option>
          <option value="day">Every day</option>
          <option value="weekdays">Monday to Friday</option>
          <option value="week">Every week</option>
        </select>
      </label>
      {every === "week" && (
        <label>
          Day
          <select value={day} onChange={(e) => on(Number(e.target.value))}>
            {days.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </label>
      )}
      {every && (
        <>
          <label>
            {every === "hour" ? "Starting from" : "Time"}
            <input
              type="time"
              value={at}
              onChange={(e) => time(e.target.value)}
            />
          </label>
          <label className="row">
            <input
              type="checkbox"
              checked={save}
              onChange={(e) => may(e.target.checked)}
            />
            Save and submit without asking
          </label>
          <small>
            Uses the recorded values, in a background tab. Chrome must be open
            and the computer awake. If it needs you, it waits and the toolbar
            icon shows “!”.
          </small>
        </>
      )}
      <button className="secondaryButton" onClick={() => void store()}>
        <Clock />
        Save schedule
      </button>
      {plan && (
        <small role="status">
          Next: {when(nextRun(plan))}
          {plan.last && (
            <>
              <br />
              Last: {when(plan.last.at)}. {plan.last.state}
            </>
          )}
        </small>
      )}
      {note && <small role="status">{note}</small>}
    </details>
  );
}
