import { ensureSites } from "./grants";
import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  List,
  PlugZap,
  ShieldOff,
  Trash2,
  ChevronLeft,
  Cloud,
  Globe2,
  HardDrive,
  KeyRound,
  Radio,
  Server,
  SlidersHorizontal,
  UserRound,
  X,
} from "lucide-react";
import { everywhere, useEverySite } from "./page";
import { defaults, languages, type Config, pattern } from "../shared/types";
import {
  catalog,
  settingsFor,
  kinds,
  providers,
  localNames,
  baseFor,
  keyId,
  remote,
} from "../providers/registry";
import { getKey, storeKey } from "../providers/vault";
import { models } from "../providers/models";
import { chat, ProviderError } from "../providers/chat";
import { remember, wake } from "../providers/failover";
import { Services } from "./Services";
import { Memory } from "./Memory";
import { UpdateSettings } from "./Updates";
type Props = {
  value: Config;
  close: () => void;
  commit: (c: Config) => void;
  clear: () => void;
};
const sections = [
  ["model", "Model", Server],
  ["services", "Services", Cloud],
  ["pages", "Pages", Globe2],
  ["details", "Details", UserRound],
  ["general", "General", SlidersHorizontal],
  ["data", "Data", HardDrive],
] as const;
export function Settings({ value, close, commit, clear }: Props) {
  const [c, set] = useState(value),
    [secret, key] = useState(""),
    [phrase, pass] = useState(""),
    [msg, note] = useState(""),
    [ids, list] = useState<string[]>([]),
    [found, discover] = useState<Config[]>([]),
    [version, bump] = useState(0),
    [details, write] = useState(""),
    [edited, touch] = useState(false),
    [part, open] = useState<(typeof sections)[number][0]>("model"),
    [shares, share] = useState<string[]>([]);
  const every = useEverySite();
  const about = catalog.find((p) => p.name === c.provider);
  useEffect(() => {
    void chrome.storage.local.get(["details", "shares"]).then((v) => {
      if (typeof v.details === "string") write(v.details);
      if (Array.isArray(v.shares)) share(v.shares);
    });
  }, []);
  function change(part: Partial<Config>) {
    set({ ...c, ...part });
    note("");
  }
  function select(provider: string, model = "") {
    key("");
    pass("");
    list([]);
    change(settingsFor(c, provider, model));
  }
  async function detect() {
    try {
      if (!(await ensureSites([pattern(defaults.base)])))
        return note("Loopback access denied.");
      note("Checking 3 local servers…");
      const entries = await Promise.all(
        localNames.map(async (provider) => {
          const cfg = { ...defaults, provider, base: providers[provider] };
          try {
            return (await models(cfg)).map((model) => ({ ...cfg, model }));
          } catch {
            return [];
          }
        }),
      );
      discover(entries.flat());
      note(
        entries.flat().length
          ? "Select a model below."
          : "No local models found. Start a server or check allowed origins.",
      );
    } catch {
      note("Could not access local servers.");
    }
  }
  async function apply(mode: string) {
    try {
      const base = baseFor(c);
      if (!(await ensureSites([pattern(base)])))
        return note("Provider access denied.");
      if (
        mode === "save" &&
        (!c.model.trim() ||
          c.steps < 1 ||
          c.steps > 100 ||
          !Number.isInteger(c.steps) ||
          c.limit < 0 ||
          c.context < 4096 ||
          c.context > 1000000 ||
          c.inputRate < 0 ||
          c.outputRate < 0)
      )
        return note(
          "Set a model, 1–100 steps, context of 4096–1000000 and non-negative rates.",
        );
      if (
        mode === "save" &&
        remote(c) &&
        !c.inputRate &&
        !c.outputRate &&
        !c.free
      )
        return note("Enter token rates, or confirm this endpoint is free.");
      note("Checking…");
      await storeKey(c, secret.trim(), phrase);
      key("");
      pass("");
      if (mode === "list") {
        const names = await models(c);
        list(names);
        note(names.length + " models found.");
      } else if (mode === "test") {
        if (!c.model.trim()) return note("Choose a model first.");
        await chat(
          c,
          await getKey(c),
          { system: "Connectivity check.", prompt: "Reply OK." },
          AbortSignal.timeout(30000),
          () => {},
        );
        await wake(c);
        bump((n) => n + 1);
        note("Connected. Streaming works.");
      } else {
        await chrome.storage.local.set({ settings: c });
        await remember(c);
        if (edited) await keepDetails();
        bump((n) => n + 1);
        commit(c);
        close();
      }
    } catch (e) {
      note(
        e instanceof ProviderError
          ? e.message
          : e instanceof Error &&
              /^(Invalid endpoint|Use a passphrase|Could not unlock|Unlock|No encrypted)/.test(
                e.message,
              )
            ? e.message
            : "Check endpoint, permissions, key and server.",
      );
    }
  }
  const input = (
    label: string,
    k: keyof Config,
    type = "text",
    name = label,
    hint = "",
  ) => (
    <label title={name}>
      {label}
      <input
        aria-label={name}
        placeholder={hint}
        type={type}
        value={String(c[k])}
        step="any"
        onChange={(e) =>
          change({
            [k]: type === "number" ? Number(e.target.value) : e.target.value,
          })
        }
      />
    </label>
  );
  const toggle = (label: string, k: keyof Config, name = label) => (
    <label className="row" title={name}>
      <input
        aria-label={name}
        type="checkbox"
        checked={!!c[k]}
        onChange={(e) => change({ [k]: e.target.checked })}
      />
      {label}
    </label>
  );
  const choose = (
    label: string,
    k: keyof Config,
    options: string[],
    name = label,
  ) => (
    <label title={name}>
      {label}
      <select
        aria-label={name}
        value={String(c[k])}
        onChange={(e) => change({ [k]: e.target.value })}
      >
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
  const keepDetails = () =>
    details.trim()
      ? chrome.storage.local.set({ details: details.trim() })
      : chrome.storage.local.remove("details");
  const online = c.provider === "Custom" || !!about?.keys;
  const credentials = (
    <>
      <div className="fields">
        <label>
          Key
          <input
            aria-label="API key"
            type="password"
            autoComplete="off"
            placeholder="Paste…"
            value={secret}
            onChange={(e) => key(e.target.value)}
          />
        </label>
        <label>
          Passphrase
          <input
            aria-label="Passphrase, optional"
            type="password"
            autoComplete="off"
            value={phrase}
            placeholder="Optional"
            onChange={(e) => pass(e.target.value)}
          />
        </label>
      </div>
      <small>
        Saved on this device, in plain text unless you set a passphrase. Leave
        empty to keep the saved key.
      </small>
    </>
  );
  const forget = (
    <button
      className="secondaryButton"
      onClick={async () => {
        try {
          const id = keyId(c);
          await chrome.storage.local.remove(id);
          await chrome.storage.session.remove(id);
          key("");
          pass("");
          note("Key removed.");
        } catch {
          note("Check endpoint.");
        }
      }}
      aria-label={"Forget key"}
      title={"Forget key"}
    >
      <Trash2 />
      Forget
    </button>
  );
  const model = (
    <>
      <div className="fields">
        <label>
          Provider
          <select
            aria-label="Provider"
            value={c.provider}
            onChange={(e) => select(e.target.value)}
          >
            {kinds.map(([kind, name]) => (
              <optgroup key={kind} label={name}>
                {catalog
                  .filter((p) => p.kind === kind)
                  .map((p) => (
                    <option key={p.name}>{p.name}</option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label>
          Model
          <input
            aria-label="Model ID"
            list="models"
            value={c.model}
            onChange={(e) => change({ model: e.target.value })}
          />
        </label>
      </div>
      <datalist id="models">
        {ids.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      {c.provider === "Custom" ? (
        <label>
          OpenAI-compatible base URL
          <input
            value={c.base}
            placeholder="https://host.example/v1"
            onChange={(e) => {
              key("");
              pass("");
              change({ base: e.target.value });
            }}
          />
        </label>
      ) : (
        <small>{c.base}</small>
      )}
      {about && (
        <small>
          {about.note}
          {["free", "trial"].includes(about.kind)
            ? " Limits change often, so check them in your account."
            : ""}
        </small>
      )}
      {online && credentials}
      <div className="row flex-wrap">
        <button
          className="secondaryButton"
          onClick={() => apply("test")}
          aria-label={"Test connection"}
          title={"Test connection"}
        >
          <PlugZap />
          Test
        </button>
        <button
          className="secondaryButton"
          onClick={() => apply("list")}
          aria-label={"List models"}
          title={"List models"}
        >
          <List />
          Models
        </button>
        {about?.keys ? (
          <button
            className="secondaryButton"
            onClick={() => void chrome.tabs.create({ url: about.keys })}
            aria-label={"Get a key for " + about.name}
            title={"Get a key for " + about.name}
          >
            <KeyRound />
            Get
          </button>
        ) : (
          <button
            className="secondaryButton"
            onClick={detect}
            aria-label={"Detect local models"}
            title={"Detect local models"}
          >
            <Radio />
            Detect
          </button>
        )}
        {online && forget}
      </div>
      {online && (
        <small>Testing sends a short prompt and can incur API charges.</small>
      )}
      {found.map((f) => (
        <button
          key={f.base + f.model}
          onClick={() => select(f.provider, f.model)}
        >
          {f.provider} · {f.model}
        </button>
      ))}
      {!online && (
        <details>
          <summary>Key</summary>
          {credentials}
          {forget}
        </details>
      )}
      {c.provider === "Ollama" && (
        <details>
          <summary>Access</summary>
          <small>
            If Ollama returns 403, add the origin below to OLLAMA_ORIGINS and
            restart Ollama. Keep Ollama on loopback.
          </small>
          <code>chrome-extension://{chrome.runtime.id}</code>
          <button
            className="secondaryButton"
            onClick={async () => {
              await navigator.clipboard.writeText(
                "chrome-extension://" + chrome.runtime.id,
              );
              note("Origin copied.");
            }}
            aria-label={"Copy origin"}
            title={"Copy origin"}
          >
            <Copy />
            Copy
          </button>
        </details>
      )}
      <details>
        <summary>Limits</summary>
        <div className="fields">
          {toggle("Tools", "tools", "Native tool calls")}
          {toggle("Vision", "vision", "Vision on explicit approval")}
          {toggle("Free", "free", "I use a free model")}
        </div>
        <small>
          Check the model’s capabilities. With tools off, Tykdo requires strict
          JSON. With vision off, visual tasks may pause.
        </small>
        <div className="fields three">
          {input("Context", "context", "number", "Context tokens")}
          {input("Steps", "steps", "number", "Max steps")}
          {input("Budget $", "limit", "number", "Max cost ($)")}
          {input("Input $", "inputRate", "number", "Input $ / 1M")}
          {input("Output $", "outputRate", "number", "Output $ / 1M")}
        </div>
        {input(
          "Fallback",
          "fallback",
          "text",
          "Fallback model on this endpoint",
          "Optional",
        )}
        <small>
          Rates are for 1 million tokens. Use the higher rates of both models.
          The limit is an estimate, not a billing guarantee.
        </small>
      </details>
    </>
  );
  const pages = (
    <>
      <label className="row">
        <input
          type="checkbox"
          checked={!!every}
          aria-label="Use the page I am on, on every site"
          onChange={async () => {
            try {
              if (every)
                await chrome.permissions.remove({ origins: everywhere });
              else if (!(await ensureSites(everywhere)))
                note("Chrome did not allow every site.");
            } catch {
              note("Chrome could not change this.");
            }
          }}
        />
        Use any page
      </label>
      <small>
        Tykdo reads a page only when you ask about it. Off, it asks for each
        site.
      </small>
      {!!shares.length && (
        <>
          <b>Page text may go to</b>
          {shares.map((x) => (
            <div className="row memoryRow" key={x}>
              <span className="grow truncate">{x}</span>
              <button
                aria-label={"Stop sending page text to " + x}
                onClick={() => {
                  const left = shares.filter((y) => y !== x);
                  share(left);
                  void chrome.storage.local.set({ shares: left });
                }}
              >
                <X />
              </button>
            </div>
          ))}
        </>
      )}
      <div className="fields">
        {input("Blocked", "block", "text", "Blocked domains", "None")}
        {input(
          "Allowed",
          "allow",
          "text",
          "Allow only these domains (blank permits all)",
          "All",
        )}
      </div>
      <small>Domains, separated by commas. Blocked wins.</small>
      <div className="fields">
        {choose("Cursor", "speed", ["Fast", "Normal", "Slow"], "Cursor speed")}
      </div>
      {toggle("Real clicks", "trusted", "Trusted input via Chrome debugger")}
      <small>
        Uses Chrome’s debugger, so Chrome shows a banner while Tykdo works.
      </small>
      <button
        className="secondaryButton"
        onClick={async () => {
          const origins = (await chrome.permissions.getAll()).origins ?? [];
          if (origins.length) await chrome.permissions.remove({ origins });
          note("Optional site grants removed.");
        }}
        aria-label={"Revoke site grants"}
        title={"Revoke site grants"}
      >
        <ShieldOff />
        Revoke
      </button>
      <small>
        Model-planned tasks share page text and labels with your selected
        provider. Screenshots require separate approval. Ask Gemini sends the
        text you review to Google, even with a local model selected.
      </small>
    </>
  );
  return (
    <>
      <header>
        <button aria-label="Back" onClick={close}>
          <ChevronLeft />
        </button>
        <b className="brand">Settings</b>
        <button className="primary" onClick={() => apply("save")}>
          <Check />
          Save
        </button>
      </header>
      {msg && (
        <div role="status" className="notice">
          {msg}
        </div>
      )}
      <div className="panes">
        <nav aria-label="Settings sections">
          {sections.map(([id, name, Icon]) => (
            <button
              key={id}
              aria-current={part === id ? "true" : undefined}
              onClick={() => open(id)}
            >
              <Icon />
              {name}
            </button>
          ))}
        </nav>
        <main className="settings" key={part}>
          {part === "model" && model}
          {part === "services" && (
            <>
              <Services
                version={version}
                pick={(s) => {
                  key("");
                  pass("");
                  list([]);
                  change({ ...s, fallback: "", vision: false });
                  open("model");
                }}
              />
              {toggle(
                "Switch at limit",
                "backup",
                "Move to the next one when a limit is reached",
              )}
              <small>
                The same request, with its page text, then goes to that service.
                Work on a local model never moves online.
              </small>
            </>
          )}
          {part === "pages" && pages}
          {part === "details" && (
            <>
              <label>
                Used only to fill forms
                <textarea
                  rows={9}
                  maxLength={12000}
                  placeholder={"Full name: \nEmail: \nMobile: \nCity: "}
                  value={details}
                  onChange={(e) => {
                    write(e.target.value);
                    touch(true);
                    note("");
                  }}
                />
              </label>
              <button
                className="secondaryButton"
                onClick={async () => {
                  await keepDetails();
                  note(details.trim() ? "Details saved." : "Details removed.");
                }}
                aria-label={"Save details"}
                title={"Save details"}
              >
                <Check />
                Save
              </button>
              <small>
                One detail per line, as “name: value”. Stored on this device
                without encryption, so leave out passwords and card numbers.
                With an online model selected, these are matched on this device
                and never sent.
              </small>
            </>
          )}
          {part === "general" && (
            <>
              <div className="fields">
                {choose("Theme", "theme", ["System", "Light", "Dark"])}
                {choose(
                  "Language",
                  "language",
                  [...languages],
                  "Reply language",
                )}
              </div>
              <UpdateSettings />
            </>
          )}
          {part === "data" && (
            <>
              <Memory value={c} change={change} />
              {toggle(
                "Keep chats",
                "history",
                "Save and restore conversations",
              )}
              <small>
                Keep chats, partial replies and finished tasks on this device.
                Reopen Tykdo in a new Chrome window to continue your last saved
                chat.
              </small>
              <button
                className="secondaryButton"
                onClick={clear}
                aria-label={"Clear finished tasks"}
                title={"Clear finished tasks"}
              >
                <Trash2 />
                Clear
              </button>
            </>
          )}
        </main>
      </div>
    </>
  );
}
