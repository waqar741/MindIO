import { useEffect, useState } from "react";
import { Copy, ExternalLink, Send, Square } from "lucide-react";
import { pattern, type Config } from "../shared/types";
import { ask, serviceId, services, type Service } from "../providers/failover";
import { ProviderError } from "../providers/chat";
import { chats } from "../tools/ask";
import { ensureSites } from "./grants";
/**
 * Sends one prompt to another AI, by API or by copy and paste. The websites of
 * ChatGPT, Claude and others do not allow automated use, so this only opens
 * them and leaves the pasting to the person.
 */
export function AskAI({
  initial,
  config,
  use,
  action,
}: {
  initial: string;
  config: Config;
  // Returns what went wrong, if anything.
  use: (text: string, from: string) => string | void;
  action: string;
}) {
  const [text, edit] = useState(initial),
    [list, load] = useState<Service[]>([]),
    [reply, paste] = useState(""),
    [from, set] = useState("another AI"),
    [note, say] = useState(""),
    [stop, running] = useState<AbortController>();
  useEffect(() => void services().then(load), []);
  useEffect(() => () => stop?.abort(), [stop]);
  async function send(s: Service) {
    const c: Config = { ...config, ...s, backup: false, fallback: "" };
    if (!(await ensureSites([pattern(c.base)])))
      return say("Chrome needs access to this service.");
    const size = text.length / 3;
    if ((size * c.inputRate + 1500 * c.outputRate) / 1e6 > c.limit)
      return say("This costs more than your limit in Settings.");
    const control = new AbortController();
    running(control);
    paste("");
    say("");
    try {
      const r = await ask(
        c,
        {
          system: "Follow the request exactly.",
          prompt: text,
          maxTokens: 1500,
        },
        {
          signal: control.signal,
          timeout: 120000,
          onDelta: (x) => paste((v) => v + x),
        },
      );
      paste(r.text);
      set(s.provider);
    } catch (e) {
      if (!control.signal.aborted)
        say(e instanceof ProviderError ? e.message : "No answer. Try another.");
    } finally {
      running(undefined);
    }
  }
  return (
    <div className="askAI">
      <label>
        This is everything that will be sent
        <textarea
          aria-label="Prompt for another AI"
          rows={6}
          maxLength={16000}
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      {list.length > 0 && (
        <div className="reviewChoices">
          {list.map((s) => (
            <button
              key={serviceId(s)}
              className="pill"
              disabled={!!stop || !text.trim()}
              title={s.model}
              onClick={() => send(s)}
            >
              <Send />
              Send to {s.provider}
            </button>
          ))}
          {stop && (
            <button className="pill" onClick={() => stop.abort()}>
              <Square />
              Stop
            </button>
          )}
        </div>
      )}
      <div className="reviewChoices">
        <button
          className="pill"
          disabled={!text.trim()}
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            say("Copied. Paste it there, then bring the answer back here.");
          }}
        >
          <Copy />
          Copy
        </button>
        {chats.map((c) => (
          <button
            key={c.name}
            className="pill"
            onClick={() => {
              set(c.name);
              void chrome.tabs.create({ url: c.url });
            }}
          >
            <ExternalLink />
            {c.name}
          </button>
        ))}
      </div>
      {note && <small role="status">{note}</small>}
      <label>
        Answer
        <textarea
          aria-label="Answer from another AI"
          rows={4}
          maxLength={24000}
          placeholder={
            list.length
              ? "The answer appears here, or paste one…"
              : "Paste the answer here…"
          }
          value={reply}
          onChange={(e) => paste(e.target.value)}
        />
      </label>
      <button
        className="secondaryButton"
        disabled={!reply.trim() || !!stop}
        onClick={() => say(use(reply, from) || "")}
      >
        {action}
      </button>
    </div>
  );
}
