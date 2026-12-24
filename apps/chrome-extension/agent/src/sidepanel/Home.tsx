import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  FilePenLine,
  LoaderCircle,
  PenLine,
  ScanText,
  SearchCheck,
  Workflow,
} from "lucide-react";
import { ProviderError } from "../providers/chat";
import { models } from "../providers/models";
import { catalog, settingsFor } from "../providers/registry";
import { defaults, pattern, type Config } from "../shared/types";
import { purposes, type Starter } from "../tools/purposes";
import { ensureSites } from "./grants";
const icons = {
  forms: FilePenLine,
  rows: FileSpreadsheet,
  seo: SearchCheck,
  repeat: Workflow,
  read: ScanText,
  write: PenLine,
} as Record<string, typeof Workflow>;
const pull = "ollama pull " + defaults.model;
/** Chooses where the thinking happens. Shown until one choice works. */
function ChooseAI({
  use,
  online,
  skip,
}: {
  use: (c: Config) => void;
  online: (c: Config) => void;
  skip: () => void;
}) {
  const [step, go] = useState<"" | "local" | "online">(""),
    [busy, work] = useState(false),
    [found, list] = useState<string[]>(),
    [note, say] = useState("");
  async function check() {
    work(true);
    say("");
    list(undefined);
    try {
      if (!(await ensureSites([pattern(defaults.base)])))
        return say("Chrome needs your permission to reach Ollama.");
      const names = await models(defaults);
      if (names.includes(defaults.model)) return use(defaults);
      list(names);
    } catch (e) {
      say(
        e instanceof ProviderError && /blocked/.test(e.message)
          ? `Ollama is running but does not know this extension yet. Allow ${location.origin} in OLLAMA_ORIGINS, then restart Ollama.`
          : "Ollama is not running. Install or start it, then check again.",
      );
    } finally {
      work(false);
    }
  }
  if (step === "local")
    return (
      <section className="setup" aria-label="Set up Ollama">
        <div className="row">
          <button aria-label="Back" onClick={() => go("")}>
            <ChevronLeft />
          </button>
          <h2>Use this computer</h2>
        </div>
        <ol>
          <li>
            Install Ollama from{" "}
            <a href="https://ollama.com/download" target="_blank">
              ollama.com
            </a>
            .
          </li>
          <li>
            Run this once. It downloads about 2.5 GB.
            <button
              className="command"
              title="Copy"
              onClick={() =>
                void navigator.clipboard
                  .writeText(pull)
                  .then(() => say("Copied."))
              }
            >
              <code>{pull}</code>
              <Copy />
            </button>
          </li>
        </ol>
        {found &&
          (found.length ? (
            <>
              <p>
                That model is not installed yet. You can start with one you
                have:
              </p>
              {found.slice(0, 6).map((model) => (
                <button
                  key={model}
                  className="option"
                  onClick={() => use({ ...defaults, model })}
                >
                  {model}
                  <ChevronRight />
                </button>
              ))}
            </>
          ) : (
            <p>Ollama is running, but no model is installed yet.</p>
          ))}
        {note && <small role="status">{note}</small>}
        <button className="primary" disabled={busy} onClick={check}>
          {busy && <LoaderCircle className="spin" />}
          Check Ollama
        </button>
      </section>
    );
  if (step === "online")
    return (
      <section className="setup" aria-label="Choose an online service">
        <div className="row">
          <button aria-label="Back" onClick={() => go("")}>
            <ChevronLeft />
          </button>
          <h2>Use a free online service</h2>
        </div>
        <p>
          What you send goes to that company. Limits change, so check them in
          your account.
        </p>
        {catalog
          .filter((p) => p.kind === "free")
          .map((p) => (
            <button
              key={p.name}
              className="option"
              onClick={() => online(settingsFor(defaults, p.name))}
            >
              <span>
                <b>{p.name}</b>
                <small>{p.note}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
      </section>
    );
  return (
    <section className="setup" aria-label="Choose your AI">
      <h2>Where should the thinking happen?</h2>
      <button className="option" onClick={() => go("local")}>
        <span>
          <b>On this computer</b>
          <small>Free and private. Needs Ollama and 16 GB of memory.</small>
        </span>
        <ChevronRight />
      </button>
      <button className="option" onClick={() => go("online")}>
        <span>
          <b>With a free online service</b>
          <small>Better at long jobs. Needs a key, with a daily limit.</small>
        </span>
        <ChevronRight />
      </button>
      <button className="later" onClick={skip}>
        Set up later. Saved automations need no AI.
      </button>
    </section>
  );
}
/** The first screen: set up once, then pick what you need done. */
export function Home({
  pick,
  use,
  online,
}: {
  pick: (s: Starter) => void;
  use: (c: Config) => void;
  online: (c: Config) => void;
}) {
  const [ready, know] = useState<boolean>(),
    [open, show] = useState("");
  useEffect(() => {
    void chrome.storage.local
      .get(["settings", "setup"])
      .then((v) => know(!!v.settings || !!v.setup));
    // Saving a service in Settings also completes this step.
    const changed = (c: Record<string, unknown>) => {
      if (c.settings || c.setup) know(true);
    };
    chrome.storage.local.onChanged.addListener(changed);
    return () => chrome.storage.local.onChanged.removeListener(changed);
  }, []);
  const done = () => {
    void chrome.storage.local.set({ setup: true });
    know(true);
  };
  const purpose = purposes.find((p) => p.id === open);
  return (
    <section className="home">
      {ready === false ? (
        <ChooseAI
          use={(c) => {
            use(c);
            done();
          }}
          online={online}
          skip={done}
        />
      ) : ready && purpose ? (
        <div className="starters">
          <button className="back" onClick={() => show("")}>
            <ChevronLeft />
            {purpose.name}
          </button>
          {purpose.starters.map((s) => (
            <button key={s.text} className="starter" onClick={() => pick(s)}>
              {s.text.trim()}
              {s.hint && <small>{s.hint}</small>}
            </button>
          ))}
        </div>
      ) : ready ? (
        <>
          <div className="purposes" role="group" aria-label="What do you need?">
            {purposes.map((p) => {
              const Icon = icons[p.id];
              return (
                <button
                  key={p.id}
                  aria-label={p.name}
                  title={p.name + ": " + p.line}
                  onClick={() => show(p.id)}
                >
                  <Icon />
                  <span>{p.word}</span>
                </button>
              );
            })}
          </div>
        </>
      ) : null}
    </section>
  );
}
