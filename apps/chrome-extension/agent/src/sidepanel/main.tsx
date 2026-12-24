import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Markdown from "react-markdown";
import {
  ArrowUp,
  Lightbulb,
  Send,
  FilePenLine,
  Plus,
  Pause,
  Play,
  Square,
  Check,
  ChevronDown,
  ChevronRight,
  Mic,
  AtSign,
  Globe2,
  Trash2,
  Pencil,
  Download,
  RotateCcw,
  AlertCircle,
  ShieldCheck,
  X,
  Search,
  FileText,
  Copy,
  Settings2,
  PanelLeft,
  SquarePen,
  Cloud,
  Cpu,
  Signal,
  SignalHigh,
  SignalLow,
  SignalMedium,
  Paperclip,
  ArrowDown,
  CheckCheck,
  LoaderCircle,
  Sparkles,
  Zap,
  Workflow,
} from "lucide-react";
import { Logo } from "./Brand";
import { Crash } from "./Crash";
import { Home } from "./Home";
import { Layer } from "./Layer";
import { levels, ModelPicker } from "./ModelPicker";
import {
  defaults,
  pattern,
  finished,
  type Task,
  type Config,
  type ChatFile,
} from "../shared/types";
import { Settings } from "./Settings";
import { ensureSites } from "./grants";
import { currentTab } from "./attachment";
import { UpdateNote } from "./Updates";
import { EverySite, ShareAccess, SiteAccess } from "./SiteAccess";
import { look, noPage, usePage } from "./page";
import { browserIntent, clickTarget } from "../tools/intent";
import { bare } from "../tools/read";
import { transferIntent } from "../tools/transfer";
import { formIntent } from "../tools/form";
import { AskAI } from "./AskAI";
import { Autopilot } from "./Autopilot";
import { Automations, saveRecipe } from "./Automations";
import { autoPatterns } from "../tools/autopilot";
import { canSave, compact as tidyMoves, sentence } from "../tools/recipe";
import { room } from "../providers/ollama";
import type { Recipe } from "../shared/types";
import { FormReview, suggest, chosen, type Picks } from "./FormReview";
import { unload, warm } from "../providers/ollama";
import { restoreView, transcript } from "./conversations";
import { remote } from "../providers/registry";
import "./style.css";
const hostTab = new URLSearchParams(location.search).get("tab");
const panelKey = hostTab && /^\d+$/.test(hostTab) ? "panel:" + hostTab : "";

const hostOf = (page?: chrome.tabs.Tab) =>
  page?.url && /^https?:/.test(page.url) ? new URL(page.url).host : undefined;
function download(content: string, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function Metrics({ t }: { t: Task }) {
  const [now, set] = useState(Date.now());
  useEffect(() => {
    if (t.end) return;
    const timer = setInterval(() => set(Date.now()), 500);
    return () => clearInterval(timer);
  }, [t.end]);
  return (
    <small className="stats">
      {Math.max(0, ((t.end ?? now) - t.started) / 1000).toFixed(1)}s ·{" "}
      {t.input + t.output} tokens ·{" "}
      {(t.inference ? (t.output * 1000) / t.inference : 0).toFixed(1)} tok/s ·
      ~${t.cost.toFixed(4)}
    </small>
  );
}
function Answer({ text }: { text: string }) {
  const [copied, set] = useState(false);
  return (
    <article>
      <Markdown skipHtml disallowedElements={["a", "img"]} unwrapDisallowed>
        {text}
      </Markdown>
      <button
        className="subtle"
        title="Copy answer"
        aria-label="Copy answer"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          set(true);
          setTimeout(() => set(false), 1600);
        }}
      >
        {copied ? <CheckCheck /> : <Copy />}
      </button>
    </article>
  );
}
function Activity({ t }: { t: Task }) {
  const debug = {
    status: t.status,
    steps: t.log.map(({ action, ms, ok }) => ({ action, ms, ok })),
    input: t.input,
    output: t.output,
    cost: t.cost,
  };
  return (
    <details className="steps" open={!t.chat && !finished(t) && !!t.log.length}>
      <summary>{t.chat ? "Details" : "Steps · " + t.log.length}</summary>
      {t.chat && (
        <small className="stats">
          {t.config.provider} · {t.config.model}
        </small>
      )}
      <Metrics t={t} />
      {t.log.map((l, i) => (
        <details key={i} className="step">
          <summary>
            <span className="row">
              {l.ok ? <Check /> : <AlertCircle />}
              <span className="grow">{l.label}</span>
              <small>{(l.ms / 1000).toFixed(1)}s</small>
            </span>
          </summary>
          <small>
            {l.ok ? "Dispatched" : "Skipped"} · {l.ms} ms including review
          </small>
          {l.shot && <img src={l.shot} alt="Approved viewport" />}
        </details>
      ))}
      <details className="debug">
        <summary>Diagnostics</summary>
        <pre>{JSON.stringify(debug, null, 2)}</pre>
        <button
          onClick={() =>
            download(JSON.stringify(debug, null, 2), "tykdo-log.json")
          }
        >
          <Download />
          Export redacted log
        </button>
      </details>
    </details>
  );
}
function App() {
  const [prompt, setPrompt] = useState(""),
    [id, setId] = useState(""),
    [tasks, setTasks] = useState<Task[]>([]),
    [error, setError] = useState("");
  const [reviewText, editReview] = useState("");
  const [picks, setPicks] = useState<Picks>({});
  const [tab, setTab] = useState<chrome.tabs.Tab>(),
    // Online services that may receive page text, and a request waiting for it.
    [shares, share] = useState<string[]>([]),
    [sharing, askShare] = useState(false),
    [again, retry] = useState(0),
    [chatOnly, asChat] = useState(false),
    // A service picked on the first screen, not saved until its key works.
    [draft, begin] = useState<Config>(),
    [pendingTab, pending] = useState<chrome.tabs.Tab>(),
    [cfg, setCfg] = useState(defaults);
  const [view, show] = useState(""),
    [filter, search] = useState(""),
    [mentions, offer] = useState<chrome.tabs.Tab[]>([]);
  const [listening, listen] = useState(false),
    [file, pick] = useState<File>(),
    [attachment, attachFile] = useState<ChatFile>(),
    [busy, setBusy] = useState(false),
    [low, warnLow] = useState("");
  const [selected, select] = useState<Task>(),
    [title, rename] = useState(""),
    [nearBottom, follow] = useState(true);
  const editor = useRef<HTMLTextAreaElement>(null),
    upload = useRef<HTMLInputElement>(null),
    dock = useRef<HTMLElement>(null),
    visited = useRef(new Set<string>()),
    interacted = useRef(false),
    feed = useRef<HTMLElement>(null);
  const t = tasks.find((x) => x.id === id);
  const turns = transcript(t, tasks);
  const lastAnswer = tasks.find((x) => x.id === t?.parentId)?.answer;
  const filling = formIntent(prompt);
  const page = usePage(hostTab ? Number(hostTab) : undefined);
  const automatic =
    !tab &&
    !chatOnly &&
    (filling ||
      (!attachment && browserIntent(prompt) && !(t?.chat && bare(prompt))));
  const browserMode = !!tab || automatic;
  const target =
    tab ?? (automatic && page?.kind === "web" ? page.tab : undefined);
  const localClick = browserMode && !!clickTarget(prompt);
  const transfer = browserMode ? transferIntent(prompt) : undefined;
  const direct = localClick || !!transfer;
  // An attached tab keeps its real address as it moves through a site.
  useEffect(() => {
    if (tab && page && tab.id === page.tab.id && tab.url !== page.tab.url)
      setTab(page.kind === "web" ? page.tab : undefined);
  }, [page]);
  useEffect(() => {
    askShare(false);
  }, [prompt, cfg.provider, cfg.base]);
  useEffect(() => {
    if (again) void start();
  }, [again]);
  useEffect(() => {
    if (!prompt.trim()) asChat(false);
  }, [prompt]);
  // Load a local model while the person types, so the first answer is quicker.
  const typing = !!prompt.trim();
  useEffect(() => {
    if (!typing || cfg.provider !== "Ollama") return;
    const stop = new AbortController();
    void chrome.permissions
      .contains({ origins: [pattern(cfg.base)] })
      .then((ok) => (ok ? warm(cfg, stop.signal) : undefined))
      .catch(() => {});
    return () => stop.abort();
  }, [typing, cfg.provider, cfg.model, cfg.context]);
  useEffect(() => {
    warnLow("");
    if (!typing || cfg.provider !== "Ollama" || !chrome.system?.memory) return;
    let live = true;
    void chrome.permissions
      .contains({ origins: [pattern(cfg.base)] })
      .then((ok) => (ok ? chrome.system.memory.getInfo() : undefined))
      .then((m) => m && room(cfg, m.availableCapacity))
      .then((x) => live && x && warnLow(x))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [typing, cfg.provider, cfg.model]);
  const [here, stand] = useState<chrome.tabs.Tab>();
  useEffect(() => {
    if (view === "automations")
      void currentTab()
        .then(stand)
        .catch(() => stand(undefined));
  }, [view]);
  const active = t && !finished(t),
    running = tasks.filter((x) => visited.current.has(x.id) && !finished(x));
  const close = () => {
    show("");
    begin(undefined);
  };
  const send = (type: string, extra: object = {}) =>
    chrome.runtime.sendMessage({ type, id, ...extra }).then((r) => {
      if (r?.error) setError(r.error);
    });
  useEffect(() => {
    let seq = 0;
    async function refresh() {
      const revision = ++seq;
      const [history, current] = await Promise.all([
        chrome.storage.local.get(null),
        chrome.storage.session.get(null),
      ]);
      if (revision !== seq) return;
      share(Array.isArray(history.shares) ? history.shares : []);
      const entries = new Map<string, Task>();
      for (const [k, v] of [
        ...Object.entries(history),
        ...Object.entries(current),
      ])
        if (k.startsWith("past:") || k.startsWith("run:"))
          entries.set(k.slice(k.indexOf(":") + 1), v as Task);
      setTasks([...entries.values()].sort((a, b) => b.started - a.started));
    }
    void chrome.storage.local.get("settings").then((v) => {
      setCfg({ ...defaults, ...(v.settings as object) });
    });
    if (panelKey)
      void restoreView(panelKey).then((saved) => {
        if (!saved || interacted.current) return;
        visited.current = new Set(saved.visited);
        void chrome.storage.session.set({ [panelKey]: saved });
        setId(saved.id);
        void refresh();
      });
    void refresh();
    chrome.storage.onChanged.addListener(refresh);
    return () => chrome.storage.onChanged.removeListener(refresh);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = cfg.theme;
  }, [cfg.theme]);
  useEffect(() => {
    pick(undefined);
    editReview(
      t?.review?.text ||
        (t?.review?.kind === "docs" && lastAnswer && lastAnswer.length <= 12000
          ? lastAnswer
          : "") ||
        "",
    );
    setPicks(t?.form ? suggest(t.form) : {});
    if (t?.approval) close();
  }, [id, t?.approval]);
  useLayoutEffect(() => {
    const el = editor.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(164, el.scrollHeight) + "px";
    }
  }, [prompt, id, active]);
  // Lay the conversation behind the floating composer. Reserve its actual
  // height at the end, including multiline drafts, review cards and zoom.
  useLayoutEffect(() => {
    const list = feed.current!,
      bottom = dock.current!;
    const resize = () => {
      list.parentElement!.style.setProperty(
        "--dock-space",
        bottom.offsetHeight + "px",
      );
      if (nearBottom) list.scrollTop = list.scrollHeight;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(bottom);
    observer.observe(list);
    if (list.firstElementChild) observer.observe(list.firstElementChild);
    return () => observer.disconnect();
  }, [id, !!t, nearBottom]);
  function chooseTask(next = "") {
    asChat(false);
    interacted.current = true;
    if (next) visited.current.add(next);
    if (panelKey && cfg.history && !chrome.extension.inIncognitoContext)
      void chrome.storage.local.set({ lastConversation: next });
    if (panelKey)
      void chrome.storage.session.set({
        [panelKey]: { id: next, visited: [...visited.current].slice(-100) },
      });
    setId(next);
    setTab(undefined);
    pending(undefined);
    askShare(false);
    attachFile(undefined);
    close();
    setError("");
    setPrompt("");
    offer([]);
    follow(true);
  }
  function change(config: Config) {
    // Two loaded models can exhaust a 16 GB laptop. Release the previous one.
    if (
      cfg.provider === "Ollama" &&
      (config.provider !== "Ollama" || config.model !== cfg.model)
    )
      void unload(cfg).catch(() => {});
    setCfg(config);
    if (!config.history) void chrome.storage.local.remove("lastConversation");
    void chrome.storage.local.set({ settings: config });
  }
  async function remove(ids: string[]) {
    await Promise.all([
      chrome.storage.local.remove(ids.map((i) => "past:" + i)),
      chrome.storage.session.remove(ids.map((i) => "run:" + i)),
    ]);
    if (ids.includes(id)) chooseTask();
    else close();
  }
  function acceptTab(page: chrome.tabs.Tab) {
    asChat(false);
    pending(undefined);
    setTab(page);
    setError("");
    offer([]);
    close();
    editor.current?.focus();
  }
  async function attach() {
    setError("");
    setTab(undefined);
    pending(undefined);
    offer([]);
    close();
    try {
      const page = await currentTab();
      if (!page.url) {
        if ((await look(page)).kind === "internal") return setError(noPage);
        return pending(page);
      }
      if (page.pendingUrl)
        return setError(
          "Wait for the page to finish loading, then attach again.",
        );
      acceptTab(page);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Chrome couldn’t identify the current tab.",
      );
    }
  }
  async function listTabs() {
    const list = (await chrome.tabs.query({ currentWindow: true })).filter(
      (p) => p.url?.startsWith("http"),
    );
    offer(list);
    show("tabs");
  }
  async function readFile(f: File) {
    if (
      f.size > 96000 ||
      !/[.](txt|md|csv|tsv|json|html?|css|js|ts|py|log|xml|yaml|yml)$/i.test(
        f.name,
      )
    )
      return setError(
        "Choose a text, code, HTML, JSON or CSV file up to 24,000 characters.",
      );
    const text = await f.text();
    if (!text || text.length > 24000 || text.includes("\0"))
      return setError("Choose a nonempty text file up to 24,000 characters.");
    attachFile({ text, name: f.name });
    setError("");
    editor.current?.focus();
  }
  function voice() {
    const Recognition = (window as any).webkitSpeechRecognition;
    if (!Recognition)
      return setError("Speech recognition is unavailable in this browser.");
    const r = new Recognition();
    if (!("processLocally" in r))
      return setError(
        "On-device speech is unavailable. Use keyboard dictation.",
      );
    r.processLocally = true;
    r.lang = navigator.language;
    r.onresult = (e: any) =>
      setPrompt((p) => (p + " " + e.results[0][0].transcript).trim());
    r.onend = () => listen(false);
    r.onerror = () => {
      listen(false);
      setError(
        "Check microphone permission and the on-device speech language pack.",
      );
    };
    try {
      listen(true);
      r.start();
    } catch {
      listen(false);
      setError("Could not start speech recognition.");
    }
  }
  /** Records a job, or repeats a saved one, on the attached or current tab. */
  async function automate(job: { record: true } | { recipe: Recipe }) {
    if (busy) return;
    setBusy(true);
    setError("");
    close();
    try {
      const page = tab ?? (await currentTab());
      if (!page.url && (await look(page)).kind === "locked")
        return pending(page);
      if (!page.url) return setError(noPage);
      if (!(await ensureSites([pattern(page.url), ...autoPatterns(cfg)])))
        return setError("Chrome needs access to this site.");
      const r = await chrome.runtime.sendMessage({
        type: "start",
        config: cfg,
        demo: false,
        tab: page.id,
        url: page.url,
        prompt:
          "recipe" in job ? "Run " + job.recipe.name : "Record an automation",
        ...job,
        ...("recipe" in job && attachment ? { attachment } : {}),
      });
      if (r.error) return setError(r.error);
      if ("recipe" in job)
        void chrome.storage.local.get("recipe:" + job.recipe.id).then((v) => {
          const old = v["recipe:" + job.recipe.id] as Recipe | undefined;
          if (old) return saveRecipe({ ...old, used: Date.now() });
        });
      chooseTask(r.id);
    } catch {
      setError("Couldn’t start. Check site access and try again.");
    } finally {
      setBusy(false);
    }
  }
  async function start(demo = false, message = prompt, allowed = false) {
    if (busy || active || pendingTab || (!demo && !message.trim())) return;
    if (attachment && tab && !filling)
      return setError(
        "Remove the file, or start with “Fill this form” to use its details.",
      );
    setBusy(true);
    close();
    setError("");
    try {
      let page = tab;
      if (automatic) {
        if (!panelKey) {
          await attach();
          return;
        }
        // Only the tab that opened this particular side panel is eligible.
        const now = await chrome.tabs
          .get(Number(hostTab))
          .catch(() => undefined);
        if (!now?.active || now.pendingUrl)
          return setError(
            "Return to the tab where you opened Tykdo and try again.",
          );
        const { kind } = await look(now);
        if (kind === "internal") return setError(noPage);
        if (kind === "locked") return pending(now);
        page = now;
      }
      if (browserMode && !page?.url)
        return setError("Choose a web tab to run this command.");
      if (page && message.length > 3000)
        return setError("Shorten the browser task to 3,000 characters.");
      // Page text never goes to a service that was not approved for it. A
      // local literal click never calls a model.
      if (
        page &&
        !demo &&
        !direct &&
        remote(cfg) &&
        !allowed &&
        !shares.includes(provider)
      )
        return askShare(true);
      const origins = [
        ...new Set([
          ...(page?.url ? [pattern(page.url), ...autoPatterns(cfg)] : []),
          ...(demo || direct ? [] : [pattern(cfg.base)]),
        ]),
      ];
      if (!(await ensureSites(origins)))
        return setError(
          "Chrome needs access to the selected site or provider. Your draft is saved here.",
        );
      const request = page?.url
        ? {
            type: "start",
            parentId: t && finished(t) ? t.id : undefined,
            automatic,
            config: cfg,
            prompt: demo ? "Show me how Tykdo sees this tab" : prompt,
            demo,
            tab: page.id,
            url: page.url,
            attachment: filling && !demo ? attachment : undefined,
          }
        : {
            type: "chat",
            parentId: t && !t.chat && finished(t) ? t.id : undefined,
            config: cfg,
            prompt: message,
            id: t?.chat ? t.id : undefined,
            attachment,
          };
      const r = await chrome.runtime.sendMessage(request);
      if (r.error) {
        return setError(r.error);
      }
      chooseTask(r.id);
    } catch {
      setError(
        "Couldn’t send. Check access to the selected provider or reload Tykdo.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function approve() {
    if (!t?.approval) return;
    if (t.destination && !(await ensureSites([pattern(t.destination)])))
      return setError("Destination permission denied.");
    let upload;
    if (t.upload) {
      if (!file || file.size > 5 * 1024 * 1024)
        return setError("Choose a file up to 5 MB.");
      const reader = new FileReader();
      const data = await new Promise<string>((ok, fail) => {
        reader.onload = () => ok(String(reader.result).split(",")[1]);
        reader.onerror = fail;
        reader.readAsDataURL(file);
      });
      upload = { data, name: file.name, type: file.type };
    }
    await send("approve", {
      approval: t.approval,
      upload,
      reviewedText: t.review ? reviewText.trim() : undefined,
      fills: t.form ? chosen(picks) : undefined,
    });
    pick(undefined);
  }
  async function saveName() {
    if (!selected || !title.trim()) return;
    for (const [area, k] of [
      [chrome.storage.local, "past:"],
      [chrome.storage.session, "run:"],
    ] as const) {
      const key = k + selected.id,
        old = (await area.get(key))[key];
      if (old)
        await area.set({ [key]: { ...old, title: title.trim().slice(0, 80) } });
    }
    show("history");
  }
  const layerName: Record<string, string> = {
    settings: "Settings",
    history: "History",
    actions: "Conversation actions",
    model: "Models",
    effort: "Reply detail",
    add: "Add context",
    ideas: "Prompt ideas",
    tabs: "Granted tabs",
    rename: "Rename conversation",
    delete: "Delete conversation",
    clear: "Clear history",
    autopilot: "How should I work?",
    automations: "Automations",
    askai: "Ask another AI",
    saveAutomation: "Save as automation",
  };
  /** Access has arrived. A request that was waiting for it goes on. */
  function allowTab(page: chrome.tabs.Tab) {
    if (!automatic) return acceptTab(page);
    pending(undefined);
    retry((n) => n + 1);
  }
  function allowShare() {
    const next = [...new Set([...shares, provider])];
    share(next);
    void chrome.storage.local.set({ shares: next });
    askShare(false);
    void start(false, prompt, true);
  }
  const mode = cfg.auto
    ? cfg.autoSave
      ? "Autopilot, also saves and submits"
      : "Autopilot, asks before saving"
    : "Asks at each step";
  const Detail = [SignalLow, SignalMedium, SignalHigh, Signal][cfg.effort];
  const excerpt = filter.trim().toLowerCase();
  const provider = remote(cfg) ? new URL(cfg.base).host : cfg.provider;
  return (
    <>
      <header className="top">
        <button
          className="glass round"
          title="History"
          aria-label="History"
          onClick={() => {
            search("");
            show("history");
          }}
        >
          <PanelLeft />
          {running.length > 0 && (
            <span className="badge">{running.length}</span>
          )}
        </button>
        {t ? (
          <button
            aria-label={"Options for " + t.title}
            aria-haspopup="dialog"
            aria-expanded={view === "actions"}
            className="glass chatTitle"
            onClick={() => show("actions")}
          >
            <span className="truncate">{t.title}</span>
            <ChevronDown />
          </button>
        ) : (
          <div className="glass chatTitle row">
            <Logo />
            <h1>Tykdo</h1>
          </div>
        )}
        <div className="glass topActions">
          {t && (
            <button
              title="New chat"
              aria-label="New task"
              onClick={() => chooseTask()}
            >
              <SquarePen />
            </button>
          )}
          <button
            aria-label="Settings"
            title="Settings"
            onClick={() => show("settings")}
          >
            <Settings2 />
          </button>
        </div>
      </header>
      {running.some((x) => x.id !== id) && (
        <nav>
          {running
            .filter((x) => x.id !== id)
            .map((x) => (
              <button
                key={x.id}
                className="glass"
                aria-label={"View task " + x.title}
                onClick={() => chooseTask(x.id)}
              >
                <i />
                {x.title}
              </button>
            ))}
        </nav>
      )}
      <main
        className="feed"
        ref={feed}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow(el.scrollHeight - el.scrollTop - el.clientHeight < 70);
        }}
      >
        {!t ? (
          <Home
            use={change}
            online={(c) => {
              begin(c);
              show("settings");
            }}
            pick={(s) => {
              if (s.open !== "file" && s.open) return show(s.open);
              if (s.open === "file") upload.current?.click();
              setPrompt(s.text);
              requestAnimationFrame(() => {
                editor.current?.focus();
                // Put the caret after the first colon that needs a value.
                const at = s.text.indexOf(": ,");
                if (at > 0) editor.current?.setSelectionRange(at + 2, at + 2);
              });
            }}
          />
        ) : (
          <section className="messages">
            {turns.map((x, i) =>
              x.role === "assistant" ? (
                <Answer key={i} text={x.content} />
              ) : (
                <div className="bubble" key={i}>
                  {x.file && (
                    <small>
                      <FileText />
                      {x.file}
                    </small>
                  )}
                  {x.content}
                </div>
              ),
            )}
            <div className="bubble">
              {t.fileName && (
                <small>
                  <FileText />
                  {t.fileName}
                </small>
              )}
              {t.prompt}
            </div>
            {!t.chat && <small className="origin">{t.origin}</small>}
            {t.chat ? (
              <>
                <span className="sr-only" role="status">
                  {t.status}
                </span>
                {active && (
                  <div className="loadingMark" aria-label="Generating reply">
                    <Logo />
                  </div>
                )}
              </>
            ) : (
              <div className="runline">
                <strong role="status">{t.status}</strong>
                {active && t.status !== "Paused" && t.status !== "Waiting" && (
                  <LoaderCircle className="spin" />
                )}
                {active && !t.chat && !t.committed && !t.record && (
                  <button
                    onClick={() =>
                      send(t.status === "Paused" ? "resume" : "pause")
                    }
                  >
                    {t.status === "Paused" ? <Play /> : <Pause />}
                    {t.status === "Paused" ? "Resume" : "Pause"}
                  </button>
                )}
                {active && (
                  <button className="stop" onClick={() => send("stop")}>
                    <Square />
                    {t.record ? "Finish recording" : "Stop"}
                  </button>
                )}
              </div>
            )}
            {t.geminiQuestion && (
              <details className="steps">
                <summary>Sent to Gemini</summary>
                <p className="whitespace-pre-wrap break-words">
                  {t.geminiQuestion}
                </p>
              </details>
            )}
            {t.transfer === "gemini" && t.answer && (
              <small className="sourceLabel">Gemini · Web response</small>
            )}
            {t.answer && <Answer text={t.answer} />}
            {t.transfer === "gemini" &&
              t.status === "Done" &&
              t.answer &&
              t.origin === "https://docs.google.com" && (
                <button
                  className="pill insertAnswer"
                  onClick={() => {
                    setPrompt("Insert the last answer in this Google Doc");
                    asChat(false);
                    editor.current?.focus();
                  }}
                >
                  <FilePenLine />
                  Insert into Docs
                </button>
              )}
            {t.chat && t.truncated && t.status === "Done" && (
              <div className="row">
                <small>Reply length limit reached.</small>
                <button
                  className="pill"
                  disabled={
                    !!prompt || !!tab || !!attachment || !!pendingTab || busy
                  }
                  onClick={() =>
                    start(
                      false,
                      "Continue from where you left off, without repeating the previous answer.",
                    )
                  }
                >
                  Continue
                </button>
              </div>
            )}
            {t.note && t.status !== "Waiting" && (
              <section className="notice">
                <p>{t.note}</p>
                <div className="row">
                  {finished(t) && !t.committed && (
                    <button
                      onClick={() => {
                        chooseTask();
                        setPrompt(t.prompt);
                      }}
                    >
                      <RotateCcw />
                      Retry
                    </button>
                  )}
                  <button onClick={() => show("settings")}>
                    <Settings2 />
                    Settings
                  </button>
                </div>
              </section>
            )}
            {t.record && active && (
              <ol className="moves" aria-label="Recorded steps">
                {tidyMoves(t.trace ?? [])
                  .slice(-8)
                  .map((m, i) => (
                    <li key={i}>{sentence(m)}</li>
                  ))}
              </ol>
            )}
            {finished(t) && canSave(t) && (
              <button
                className="pill"
                aria-label="Save as automation"
                title="Save as automation"
                onClick={() => {
                  rename(t.record ? "" : t.title);
                  show("saveAutomation");
                }}
              >
                <Workflow />
                Save
              </button>
            )}
            {t.served && (
              <small className="stats">Answered by {t.served}</small>
            )}
            {(!t.chat || !active) && <Activity key={t.id} t={t} />}
            {finished(t) && t.opened.length > 0 && (
              <button className="pill" onClick={() => send("cleanup")}>
                Close agent tabs
              </button>
            )}
          </section>
        )}
      </main>
      <footer className="dock" ref={dock}>
        {!nearBottom && t && (
          <button
            aria-label="Scroll to latest"
            className="glass jump round"
            onClick={() => follow(true)}
          >
            <ArrowDown />
          </button>
        )}
        {error && (
          <div className="error row" role="alert">
            <AlertCircle />
            {error}
            <button aria-label="Dismiss" onClick={() => setError("")}>
              <X />
            </button>
          </div>
        )}
        {!active && !pendingTab && !sharing && !error && <UpdateNote />}
        {!t && !prompt && !pendingTab && panelKey && <EverySite />}
        {sharing && browserMode && (
          <ShareAccess
            site={hostOf(target) ?? "this page"}
            service={provider}
            accept={allowShare}
            cancel={() => askShare(false)}
          />
        )}
        {pendingTab && (
          <SiteAccess
            target={pendingTab}
            accept={allowTab}
            cancel={() => pending(undefined)}
          />
        )}
        {t?.status === "Waiting" ? (
          <section
            key={t.approval}
            className="glass approval"
            aria-label="Review action"
          >
            <div className="row">
              {t.review?.kind === "gemini" ? (
                <Send />
              ) : t.review?.kind === "docs" ? (
                <FilePenLine />
              ) : (
                <ShieldCheck />
              )}
              <b>
                {t.review?.kind === "gemini"
                  ? "Ask Gemini"
                  : t.review?.kind === "docs"
                    ? "Insert into Google Docs"
                    : t.form
                      ? "Review form"
                      : "Review action"}
              </b>
            </div>
            <p>{t.note}</p>
            {t.form && (
              <FormReview
                form={t.form}
                picks={picks}
                change={setPicks}
                config={cfg}
              />
            )}
            {t.review && (
              <>
                <textarea
                  className="reviewText"
                  aria-label={
                    t.review.kind === "gemini"
                      ? "Gemini prompt"
                      : "Document text"
                  }
                  rows={5}
                  placeholder={
                    t.review.kind === "gemini"
                      ? "Enter your question or paste the details…"
                      : "Paste or edit the paragraph here…"
                  }
                  maxLength={12000}
                  value={reviewText}
                  onChange={(e) => editReview(e.target.value)}
                />
                <div className="reviewChoices">
                  {(
                    [
                      ["Selected text", t.review.selection],
                      ["Form labels", t.review.fields],
                      ["Last answer", lastAnswer],
                    ] as const
                  ).map(
                    ([label, value]) =>
                      value &&
                      value !== reviewText && (
                        <button
                          className="pill"
                          key={label}
                          disabled={
                            reviewText.length + value.length + 2 > 12000
                          }
                          onClick={() =>
                            editReview(
                              (v) => (v.trim() ? v + "\n\n" : "") + value,
                            )
                          }
                        >
                          + {label}
                        </button>
                      ),
                  )}
                </div>
                {lastAnswer && lastAnswer.length > 12000 && (
                  <small>
                    The previous answer exceeds 12,000 characters. Paste the
                    part you want to use.
                  </small>
                )}
              </>
            )}
            {t.upload && (
              <input
                aria-label="Choose upload"
                type="file"
                onChange={(e) => pick(e.target.files?.[0])}
              />
            )}
            <div className="row">
              <button className="secondaryButton" onClick={() => send("stop")}>
                Decline
              </button>
              <button
                className="primary"
                onClick={approve}
                disabled={
                  (!!t.review && !reviewText.trim()) ||
                  (!!t.form && !chosen(picks).length)
                }
              >
                {t.review?.kind === "gemini"
                  ? "Open & send"
                  : t.review?.kind === "docs"
                    ? "Insert once"
                    : t.form
                      ? "Fill " +
                        chosen(picks).length +
                        (chosen(picks).length === 1 ? " field" : " fields")
                      : "Approve once"}
              </button>
            </div>
          </section>
        ) : active && !t.chat ? (
          <div className="working glass">
            {t.status !== "Paused" && (
              <div className="loadingMark">
                <Logo />
              </div>
            )}
            <span>
              {t.status === "Paused"
                ? "Waiting for you"
                : t.record
                  ? "Recording your steps"
                  : t.config.auto
                    ? "Autopilot is working"
                    : "Working on this tab"}
            </span>
            <button
              className="stop"
              title={t.record ? "Finish" : "Stop now"}
              aria-label={t.record ? "Finish recording now" : "Stop now"}
              onClick={() => send("stop")}
            >
              <Square />
            </button>
          </div>
        ) : (
          <div className="composer glass">
            {attachment && (
              <div
                className="attachment"
                title={
                  attachment.name +
                  " · " +
                  attachment.text.length +
                  " characters"
                }
              >
                <FileText />
                <div>
                  <FileText />
                  <b className="truncate">{attachment.name}</b>
                </div>
                <button
                  aria-label="Remove file"
                  onClick={() => attachFile(undefined)}
                >
                  <X />
                </button>
              </div>
            )}
            {!pendingTab && (browserMode || !attachment || remote(cfg)) && (
              <div className="chips">
                {browserMode ? (
                  <div
                    className={"tabchip" + (automatic ? " automatic" : "")}
                    role="group"
                    aria-label="Browser task"
                  >
                    <Globe2 />
                    <span className="truncate">
                      {target
                        ? hostOf(target)
                        : page?.kind === "internal"
                          ? "Chrome"
                          : "Page"}
                    </span>
                    <button
                      aria-label="Remove attachment"
                      title="Send as chat only"
                      onClick={() => {
                        setTab(undefined);
                        asChat(true);
                        editor.current?.focus();
                      }}
                    >
                      <X />
                    </button>
                  </div>
                ) : attachment ? null : (
                  <button
                    className="tabchip idle"
                    aria-label="Attach current tab"
                    title={
                      page?.kind === "internal"
                        ? "Chrome keeps its own pages closed to extensions"
                        : "Ask about this page"
                    }
                    onClick={attach}
                  >
                    <Globe2 />
                    <span className="truncate">
                      {page?.kind === "web"
                        ? hostOf(page.tab)
                        : page?.kind === "internal"
                          ? "Chrome"
                          : "Page"}
                    </span>
                  </button>
                )}
                {browserMode && !transfer && (
                  <button
                    className={"modechip" + (cfg.auto ? " on" : "")}
                    aria-label={mode + ". Change"}
                    title={mode}
                    onClick={() => show("autopilot")}
                  >
                    {cfg.auto ? <Zap /> : <ShieldCheck />}
                    {cfg.auto ? "Auto" : "Ask"}
                  </button>
                )}
                {remote(cfg) && !direct && (
                  <span
                    className="goes"
                    role="note"
                    aria-label={"Sending to " + provider}
                    title={"Your message goes to " + provider}
                  >
                    <Cloud />
                    <span className="truncate">{provider}</span>
                  </span>
                )}
              </div>
            )}
            {low && <small className="explain">{low}</small>}
            <textarea
              aria-label="Task"
              rows={1}
              ref={editor}
              maxLength={browserMode ? 3000 : 10000}
              placeholder={t ? "Reply…" : "Ask…"}
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                if (/(?:^|\s)@$/.test(e.target.value) && !attachment)
                  void listTabs();
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  void start();
                }
              }}
            />
            <div className="row controls">
              <button
                title="Add context"
                aria-label="Add context"
                onClick={() => show("add")}
              >
                <Plus />
              </button>
              <div className="picker">
                <button
                  aria-label="Choose model"
                  title={provider + " · " + cfg.model}
                  onClick={() => show("model")}
                >
                  <Cpu />
                  <span className="truncate">{cfg.model.split("/").pop()}</span>
                </button>
                <button
                  aria-label="Reply detail"
                  title={"Reply detail: " + levels[cfg.effort]}
                  onClick={() => show("effort")}
                >
                  <Detail />
                </button>
              </div>
              <button
                title="On-device dictation"
                aria-label="On-device dictation"
                disabled={listening}
                onClick={voice}
              >
                <Mic className={listening ? "recording" : ""} />
              </button>
              {active ? (
                <button
                  className="send stopReply"
                  aria-label="Stop"
                  title="Stop reply"
                  onClick={() => send("stop")}
                >
                  <Square />
                </button>
              ) : (
                <button
                  className="send"
                  aria-label="Run"
                  title={browserMode ? "Run on this tab" : "Send"}
                  disabled={!prompt.trim() || busy || !!pendingTab}
                  onClick={() => start()}
                >
                  {busy ? (
                    <div className="loadingMark">
                      <Logo />
                    </div>
                  ) : (
                    <ArrowUp />
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </footer>
      <input
        hidden
        type="file"
        ref={upload}
        accept=".txt,.md,.html,.json,.csv,.tsv,.css,.js,.ts,.xml,.py,.log,.yaml,.yml"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void readFile(f);
          e.target.value = "";
        }}
      />
      {view && (
        <Layer key={view} kind={view} name={layerName[view]} close={close}>
          {view === "settings" && (
            <Settings
              value={draft ?? cfg}
              close={close}
              commit={change}
              clear={() => show("clear")}
            />
          )}
          {(view === "model" || view === "effort") && (
            <ModelPicker
              detail={view === "effort"}
              openModels={() => show("model")}
              value={cfg}
              change={change}
              close={close}
              settings={() => show("settings")}
            />
          )}
          {view === "add" && (
            <div className="tiles">
              {(
                [
                  [
                    "File",
                    "Upload a text file",
                    Paperclip,
                    !!tab,
                    () => {
                      close();
                      upload.current?.click();
                    },
                  ],
                  ["Page", "Use current page", Globe2, !!attachment, attach],
                  [
                    "Tabs",
                    "Choose from open tabs",
                    AtSign,
                    !!attachment,
                    listTabs,
                  ],
                  [
                    "Repeat",
                    "Automations: repeat a saved job",
                    Workflow,
                    false,
                    () => show("automations"),
                  ],
                  [
                    "Consult",
                    "Consult another AI",
                    Sparkles,
                    !!tab,
                    () => show("askai"),
                  ],
                  [
                    "Ideas",
                    "Prompt ideas",
                    Lightbulb,
                    false,
                    () => show("ideas"),
                  ],
                  ...(tab
                    ? ([
                        [
                          "Demo",
                          "Demo: scroll this page",
                          ArrowDown,
                          false,
                          () => start(true),
                        ],
                      ] as const)
                    : []),
                ] as [string, string, typeof X, boolean, () => void][]
              ).map(([word, name, Icon, off, run]) => (
                <button
                  key={word}
                  aria-label={name}
                  title={name}
                  disabled={off}
                  onClick={() => void run()}
                >
                  <Icon />
                  {word}
                </button>
              ))}
            </div>
          )}
          {view === "ideas" && (
            <>
              <div className="row heading">
                <Lightbulb />
                <h2>Prompt ideas</h2>
                <button aria-label="Close suggestions" onClick={close}>
                  <X />
                </button>
              </div>
              {(tab
                ? [
                    "Fill this form with my saved details.",
                    "Check the SEO of this page.",
                    "Check the SEO of the whole site.",
                    "Write the SEO title and description and fill them in.",
                    "Summarize this page in three points.",
                    "Find the main heading and the most important links.",
                    "Which fields on this form are required?",
                  ]
                : attachment
                  ? [
                      "Summarize the attached file.",
                      "Find inconsistencies in this file.",
                      "Turn this file into a checklist.",
                    ]
                  : [
                      "Help me plan my day.",
                      "Draft a short reply to this message.",
                      "Explain this topic in simple terms.",
                    ]
              ).map((idea) => (
                <button
                  key={idea}
                  className="option text-left"
                  onClick={() => {
                    setPrompt((p) => (p ? p + "\n" + idea : idea));
                    close();
                    requestAnimationFrame(() => editor.current?.focus());
                  }}
                >
                  {idea}
                </button>
              ))}
            </>
          )}
          {view === "tabs" && (
            <>
              <h2>Accessible tabs</h2>
              {mentions.map((p) => (
                <button
                  key={p.id}
                  className="option"
                  onClick={() => {
                    acceptTab(p);
                    setPrompt(prompt.replace(/@$/, ""));
                  }}
                >
                  <Globe2 />
                  <span className="truncate">{p.title || p.url}</span>
                </button>
              ))}
              <button className="option more" onClick={attach}>
                <Globe2 />
                Page
              </button>
            </>
          )}
          {view === "history" && (
            <>
              <div className="row heading">
                <PanelLeft />
                <h2>History</h2>
                <button aria-label="Close history" onClick={close}>
                  <X />
                </button>
              </div>
              <label className="search">
                <Search />
                <input
                  type="search"
                  placeholder="Search conversations"
                  aria-label="Search history"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <button className="option drawerNew" onClick={() => chooseTask()}>
                <SquarePen /> New chat
              </button>
              <div className="historyList">
                {!tasks.length && <p>Your conversations will appear here.</p>}
                {tasks
                  .filter((x) =>
                    (
                      x.title +
                      x.prompt +
                      (x.geminiQuestion ?? "") +
                      x.answer +
                      JSON.stringify(x.turns ?? [])
                    )
                      .toLowerCase()
                      .includes(excerpt),
                  )
                  .map((x) => (
                    <div
                      key={x.id}
                      className="row historyItem"
                      data-current={x.id === id}
                    >
                      <button
                        className="entry"
                        onClick={() => chooseTask(x.id)}
                      >
                        <span className="truncate">{x.title}</span>
                        <small>
                          {x.status} ·{" "}
                          {new Date(x.started).toLocaleDateString()}
                        </small>
                      </button>
                      {finished(x) && (
                        <>
                          <button
                            title="Rename"
                            onClick={() => {
                              select(x);
                              rename(x.title);
                              show("rename");
                            }}
                          >
                            <Pencil />
                          </button>
                          <button
                            title="Delete"
                            onClick={() => {
                              select(x);
                              show("delete");
                            }}
                          >
                            <Trash2 />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
              </div>
            </>
          )}
          {view === "actions" && t && (
            <>
              {finished(t) && (
                <button
                  className="option"
                  onClick={() => {
                    select(t);
                    rename(t.title);
                    show("rename");
                  }}
                >
                  <Pencil />
                  Rename
                </button>
              )}
              <button
                className="option"
                onClick={() => {
                  chooseTask();
                  setPrompt(t.prompt);
                }}
              >
                <RotateCcw />
                Re-run
              </button>
              <button
                className="option"
                onClick={() => {
                  download(
                    [
                      "# " + t.title,
                      ...turns.map((x) => "**" + x.role + "**\n" + x.content),
                      t.prompt,
                      ...(t.geminiQuestion
                        ? ["**Sent to Gemini**\n" + t.geminiQuestion]
                        : []),
                      ...t.log.map(
                        (l) => "- " + l.label + " (" + l.ms + " ms)",
                      ),
                      t.answer,
                    ].join("\n\n"),
                    "tykdo.md",
                  );
                  close();
                }}
              >
                <Download />
                Export Markdown
              </button>
              {finished(t) && (
                <button
                  className="option destructive"
                  onClick={() => {
                    select(t);
                    show("delete");
                  }}
                >
                  <Trash2 />
                  Delete
                </button>
              )}
            </>
          )}
          {view === "autopilot" && (
            <>
              <Autopilot value={cfg} change={change} />
              <div className="row">
                <button className="primary" onClick={close}>
                  Done
                </button>
              </div>
            </>
          )}
          {view === "automations" && (
            <Automations
              host={hostOf(tab ?? here)}
              mode={
                cfg.auto
                  ? cfg.autoSave
                    ? "Runs on Autopilot and may save or submit."
                    : "Runs on Autopilot and asks before saving."
                  : "Asks at each step. Turn on Autopilot above the message box to run it in one go."
              }
              file={attachment}
              record={() => void automate({ record: true })}
              run={(recipe) => void automate({ recipe })}
              chooseFile={() => upload.current?.click()}
            />
          )}
          {view === "askai" && (
            <>
              <h2>Ask another AI</h2>
              <AskAI
                initial={prompt}
                config={cfg}
                action="Attach this answer"
                use={(text, from) => {
                  attachFile({ name: from + " answer.txt", text });
                  close();
                  requestAnimationFrame(() => editor.current?.focus());
                }}
              />
            </>
          )}
          {view === "saveAutomation" && t && (
            <>
              <h2>Save as automation</h2>
              <input
                aria-label="Automation name"
                placeholder="Name"
                maxLength={80}
                value={title}
                onChange={(e) => rename(e.target.value)}
              />
              <p>
                {tidyMoves(t.trace ?? []).length} steps. Text you typed is saved
                on this device and can be changed before each run.
              </p>
              <div className="row">
                <button onClick={close}>Cancel</button>
                <button
                  className="primary"
                  disabled={!title.trim()}
                  onClick={async () => {
                    await saveRecipe({
                      id: crypto.randomUUID(),
                      name: title.trim(),
                      url: t.startUrl ?? t.origin + "/",
                      moves: tidyMoves(t.trace ?? []),
                      made: Date.now(),
                    });
                    show("automations");
                  }}
                >
                  Save
                </button>
              </div>
            </>
          )}
          {view === "rename" && (
            <>
              <h2>Rename conversation</h2>
              <input
                aria-label="Conversation name"
                value={title}
                onChange={(e) => rename(e.target.value)}
              />
              <div className="row">
                <button onClick={close}>Cancel</button>
                <button className="primary" onClick={saveName}>
                  Save
                </button>
              </div>
            </>
          )}
          {(view === "clear" || view === "delete") && (
            <>
              <h2>
                {view === "clear"
                  ? "Clear finished conversations?"
                  : "Delete conversation?"}
              </h2>
              <p>
                {view === "clear"
                  ? "Active tasks will keep running."
                  : selected?.title}
              </p>
              <div className="row">
                <button onClick={close}>Cancel</button>
                <button
                  className="stop"
                  onClick={() =>
                    remove(
                      view === "clear"
                        ? tasks.filter(finished).map((x) => x.id)
                        : [selected!.id],
                    )
                  }
                >
                  Delete
                </button>
              </div>
            </>
          )}
        </Layer>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <Crash>
    <App />
  </Crash>,
);
