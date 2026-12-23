import { ensureSites } from "./grants";
import { useEffect, useState } from "react";
import {
  ChevronLeft,
  Radio,
  ShieldCheck,
  Server,
  KeyRound,
} from "lucide-react";
import { defaults, languages, type Config, pattern } from "../shared/types";
import {
  catalog,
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
type Props = {
  value: Config;
  close: () => void;
  commit: (c: Config) => void;
  clear: () => void;
};
export function Settings({ value, close, commit, clear }: Props) {
  const [c, set] = useState(value),
    [secret, key] = useState(""),
    [phrase, pass] = useState(""),
    [msg, note] = useState(""),
    [ids, list] = useState<string[]>([]),
    [found, discover] = useState<Config[]>([]),
    [version, bump] = useState(0),
    [details, write] = useState("");
  const about = catalog.find((p) => p.name === c.provider);
  useEffect(() => {
    void chrome.storage.local
      .get("details")
      .then((v) => typeof v.details === "string" && write(v.details));
  }, []);
  function change(part: Partial<Config>) {
    set({ ...c, ...part });
    note("");
  }
  function select(provider: string, model = "") {
    key("");
    pass("");
    list([]);
    change({
      provider,
      base: providers[provider],
      model:
        model ||
        (provider === "Ollama"
          ? defaults.model
          : (catalog.find((p) => p.name === provider)?.model ?? "")),
      free: ["free", "trial"].includes(
        catalog.find((p) => p.name === provider)?.kind ?? "",
      ),
      fallback: "",
      tools: !localNames.includes(provider),
      vision: false,
      inputRate: 0,
      outputRate: 0,
    });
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
  const input = (label: string, k: keyof Config, type = "text") => (
    <label>
      {label}
      <input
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
  const toggle = (label: string, k: keyof Config) => (
    <label className="row">
      <input
        type="checkbox"
        checked={!!c[k]}
        onChange={(e) => change({ [k]: e.target.checked })}
      />
      {label}
    </label>
  );
  const choose = (label: string, k: keyof Config, options: string[]) => (
    <label>
      {label}
      <select
        value={String(c[k])}
        onChange={(e) => change({ [k]: e.target.value })}
      >
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <header>
        <button aria-label="Back" onClick={close}>
          <ChevronLeft />
        </button>
        <b className="brand">Settings</b>
        <button className="primary" onClick={() => apply("save")}>
          Save
        </button>
      </header>
      {msg && (
        <div role="status" className="notice">
          {msg}
        </div>
      )}
      <main className="settings">
        <h2>
          <Server />
          Model connection
        </h2>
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
        {about?.keys && (
          <button
            className="secondaryButton"
            onClick={() => void chrome.tabs.create({ url: about.keys })}
          >
            <KeyRound />
            Get a key for {about.name}
          </button>
        )}
        <button className="secondaryButton" onClick={detect}>
          <Radio />
          Detect local models
        </button>
        {found.map((f) => (
          <button
            key={f.base + f.model}
            onClick={() => select(f.provider, f.model)}
          >
            {f.provider} · {f.model}
          </button>
        ))}
        <label>
          Model ID
          <input
            aria-label="Model ID"
            list="models"
            value={c.model}
            onChange={(e) => change({ model: e.target.value })}
          />
        </label>
        <datalist id="models">
          {ids.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <details key={c.provider} open={!!about?.keys}>
          <summary>Fallback and credentials</summary>
          {input("Fallback model on this endpoint (optional)", "fallback")}
          <h2>
            <KeyRound />
            Credentials
          </h2>
          <label>
            API key
            <input
              type="password"
              autoComplete="off"
              placeholder="Leave empty to keep saved key"
              value={secret}
              onChange={(e) => key(e.target.value)}
            />
          </label>
          <label>
            Passphrase
            <input
              type="password"
              autoComplete="off"
              value={phrase}
              placeholder="Encrypt a new key or unlock a saved one"
              onChange={(e) => pass(e.target.value)}
            />
          </label>
          <small>
            Save, List and Test store any new key locally. Without a passphrase
            the key is stored in plain text. Unlock once per browser session.
          </small>

          <button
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
          >
            Forget key
          </button>
        </details>
        <div className="row flex-wrap">
          <button className="secondaryButton" onClick={() => apply("list")}>
            List models
          </button>
          <button className="secondaryButton" onClick={() => apply("test")}>
            Test connection
          </button>
        </div>
        {c.provider === "Ollama" ? (
          <details>
            <summary>Ollama access</summary>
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
            >
              Copy origin
            </button>
          </details>
        ) : (
          <small>Testing sends a short prompt and can incur API charges.</small>
        )}
        <details>
          <summary>Online services</summary>
          <Services
            version={version}
            pick={(s) => {
              key("");
              pass("");
              list([]);
              change({ ...s, fallback: "", vision: false });
            }}
          />
          {toggle("Move to the next one when a limit is reached", "backup")}
          <small>
            The same request, with its page text, then goes to that service.
            Work on a local model never moves online.
          </small>
        </details>
        {choose("Theme", "theme", ["System", "Light", "Dark"])}
        {choose("Reply language", "language", [...languages])}
        <details>
          <summary>Model capabilities and limits</summary>
          <h2>Capabilities & limits</h2>
          {toggle("Native tool calls", "tools")}
          {toggle("Vision on explicit approval", "vision")}
          <small>
            Check the model’s capabilities. With tools off, Mind IO requires
            strict JSON. With vision off, visual tasks may pause.
          </small>
          <div className="grid grid-cols-2 gap-x-3">
            {input("Context tokens", "context", "number")}
            {input("Max steps", "steps", "number")}
            {input("Input $ / 1M", "inputRate", "number")}
            {input("Output $ / 1M", "outputRate", "number")}
            {input("Max cost ($)", "limit", "number")}
          </div>
          {toggle("I use a free model", "free")}
          <small>
            Use the higher rates of both models. The limit is an estimate, not a
            billing guarantee.
          </small>
        </details>
        <details>
          <summary>Permissions and browser controls</summary>
          <h2>
            <ShieldCheck />
            Browser access
          </h2>
          {toggle("Trusted input via Chrome debugger", "trusted")}
          {input("Allow only these domains (blank permits all)", "allow")}
          {input("Blocked domains", "block")}
          <small>
            Separate domains with commas. Subdomains are included. Blocks take
            precedence.
          </small>
          {choose("Cursor speed", "speed", ["Fast", "Normal", "Slow"])}
        </details>
        <details>
          <summary>My details</summary>
          <label>
            Used only to fill forms
            <textarea
              rows={7}
              maxLength={12000}
              placeholder={"Full name: \nEmail: \nMobile: \nCity: "}
              value={details}
              onChange={(e) => {
                write(e.target.value);
                note("");
              }}
            />
          </label>
          <small>
            One detail per line, as “name: value”. Stored on this device without
            encryption, so leave out passwords and card numbers. With an online
            model selected, these are matched on this device and never sent.
          </small>
          <button
            className="secondaryButton"
            onClick={async () => {
              if (details.trim())
                await chrome.storage.local.set({ details: details.trim() });
              else await chrome.storage.local.remove("details");
              note(details.trim() ? "Details saved." : "Details removed.");
            }}
          >
            Save details
          </button>
        </details>
        <details>
          <summary>Local data</summary>
          <Memory value={c} change={change} />
          {toggle("Save and restore conversations", "history")}
          <small>
            Keep chats, partial replies and finished tasks on this device.
            Reopen Mind IO in a new Chrome window to continue your last saved
            chat.
          </small>
          <button className="secondaryButton" onClick={clear}>
            Clear finished tasks
          </button>
          <button
            className="secondaryButton"
            onClick={async () => {
              const origins = (await chrome.permissions.getAll()).origins ?? [];
              if (origins.length) await chrome.permissions.remove({ origins });
              note("Optional site grants removed.");
            }}
          >
            Revoke site grants
          </button>
          <p>
            Model-planned tasks share page text and labels with your selected
            provider. Screenshots require separate approval. Ask Gemini sends
            the text you review to Google, even with a local model selected.
          </p>
        </details>
      </main>
    </>
  );
}
