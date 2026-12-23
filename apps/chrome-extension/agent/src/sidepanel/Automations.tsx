import { useEffect, useState } from "react";
import { Circle, FileText, Play, Trash2, ChevronLeft } from "lucide-react";
import type { ChatFile, Recipe } from "../shared/types";
import { inputs, sentence, withInputs } from "../tools/recipe";
import { readRows } from "../tools/form";
export async function recipes() {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([k]) => k.startsWith("recipe:"))
    .map(([, r]) => r as Recipe)
    .sort((a, b) => (b.used ?? b.made) - (a.used ?? a.made));
}
export const saveRecipe = (r: Recipe) =>
  chrome.storage.local.set({ ["recipe:" + r.id]: r });
/** Saved jobs that repeat without a model. */
export function Automations({
  host,
  record,
  run,
  chooseFile,
  file,
  mode,
}: {
  mode: string;
  host?: string;
  record: () => void;
  run: (r: Recipe) => void;
  chooseFile: () => void;
  file?: ChatFile;
}) {
  const [list, load] = useState<Recipe[]>([]),
    [open, show] = useState<Recipe>(),
    [values, set] = useState<Record<string, string>>({}),
    [sure, ask] = useState(false);
  const refresh = () => recipes().then(load);
  useEffect(() => void refresh(), []);
  if (open) {
    const fields = inputs(open);
    const rows = file ? readRows(file.text, file.name) : [];
    const site = new URL(open.url).host;
    return (
      <div className="automation">
        <div className="row heading">
          <button
            aria-label="Back to automations"
            onClick={() => show(undefined)}
          >
            <ChevronLeft />
          </button>
          <h2 className="truncate">{open.name}</h2>
        </div>
        <small>
          {site} · {open.moves.length} steps
        </small>
        {rows.length > 0 ? (
          <p>
            Runs once for each of the {rows.length} rows in {file!.name}.
            Headings that match a name below replace its value.
          </p>
        ) : null}
        {fields.map((f) => (
          <label key={f.name}>
            {f.name}
            <input
              value={values[f.name] ?? f.value}
              maxLength={5000}
              onChange={(e) => set({ ...values, [f.name]: e.target.value })}
            />
          </label>
        ))}
        <details>
          <summary>Steps</summary>
          <ol>
            {open.moves.map((m, i) => (
              <li key={i}>{sentence(m)}</li>
            ))}
          </ol>
        </details>
        {host !== site && (
          <small role="status">Open {site} in this tab to run it.</small>
        )}
        <small>{mode}</small>
        <div className="row flex-wrap">
          <button
            className="primary"
            disabled={host !== site}
            onClick={() => run(withInputs(open, values))}
          >
            <Play />
            Run
          </button>
          <button className="secondaryButton" onClick={chooseFile}>
            <FileText />
            {rows.length ? "Change CSV" : "Use a CSV"}
          </button>
          <button
            className="secondaryButton destructive"
            onClick={async () => {
              if (!sure) return ask(true);
              await chrome.storage.local.remove("recipe:" + open.id);
              ask(false);
              show(undefined);
              void refresh();
            }}
          >
            <Trash2 />
            {sure ? "Delete for good" : "Delete"}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="automation">
      <h2>Automations</h2>
      {!list.length && (
        <p>
          Do a job once and Mind IO repeats it, with new details each time. No
          model is needed, so it is quick and works the same every time.
        </p>
      )}
      {list.map((r) => (
        <button
          key={r.id}
          className="option"
          onClick={() => {
            set({});
            show(r);
          }}
        >
          <Play />
          <span className="truncate">{r.name}</span>
          <small>{new URL(r.url).host}</small>
        </button>
      ))}
      <button className="option more" onClick={record} disabled={!host}>
        <Circle />
        {host ? "Record a new one on this tab" : "Open a web page to record"}
      </button>
    </div>
  );
}
