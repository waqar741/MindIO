import type { Upload } from "../shared/types";
import type { Action } from "../tools/actions";
export type Control = {
  id: number;
  role: string;
  label: string;
  link?: string;
  popup?: boolean;
  options?: string[];
  sensitive: boolean;
  searchField?: boolean;
  fieldLabel?: string;
  clickable?: boolean;
};
export type Snapshot = {
  url: string;
  stamp: string;
  controls: Control[];
  text: string;
  wall: boolean;
  visual: boolean;
};
type Point = { x: number; y: number };
type Entry = { el: HTMLElement; info: Control; frames: HTMLIFrameElement[] };
type FrameState = {
  owner: string;
  root: HTMLElement;
  shadow: ShadowRoot;
  ids: WeakMap<Element, number>;
  seq: number;
  stamp: string;
  stopped: boolean;
  entries: Map<number, Entry>;
  url: string;
  esc: (e: KeyboardEvent) => void;
};
export type Input = {
  file?: Upload;
  expectedQuery?: string;
  task: string;
  origin: string;
  mode: "observe" | "preview" | "prepare" | "fallback" | "clear" | "check";
  stamp?: string;
  action?: Action;
  speed?: string;
};
export type Result = {
  snapshot?: Snapshot;
  point?: Point;
  end?: Point;
  error?: string;
  focused?: boolean;
};
// Serialized by chrome.scripting. All runtime dependencies stay in this isolated world.
export async function page(req: Input): Promise<Result> {
  const host = globalThis as typeof globalThis & { mindIO?: FrameState };
  let state = host.mindIO;
  if (req.mode === "clear") {
    if (state?.owner === req.task) {
      state.stopped = true;
      state.root.remove();
      window.removeEventListener("keydown", state.esc, true);
      delete host.mindIO;
    }
    return {};
  }
  if (location.origin !== req.origin) return { error: "Origin changed" };
  if (state?.owner === req.task && state.stopped) return { error: "Stopped" };
  if (!state || state.owner !== req.task || !state.root.isConnected) {
    if (req.mode !== "observe") return { error: "Document changed" };
    if (state) {
      state.stopped = true;
      state.root.remove();
      window.removeEventListener("keydown", state.esc, true);
    }
    const root = document.createElement("div");
    root.style.cssText =
      "all:initial!important;pointer-events:none!important;position:fixed!important;inset:0!important;z-index:2147483647!important;display:block!important";
    const shadow = root.attachShadow({ mode: "closed" });
    // Create nodes without an HTML sink so the cursor also works on pages
    // that enforce Trusted Types.
    const css = document.createElement("style");
    css.textContent = `
 :host{color-scheme:light}*{box-sizing:border-box;pointer-events:none}
 .frame{position:fixed;inset:0;border:3px solid #1675ee;box-shadow:inset 0 0 18px #318aff33}
 .pill{position:fixed;top:8px;right:14px;display:flex;align-items:center;gap:10px;padding:5px 6px 5px 12px;border-radius:18px;background:#1d2432;color:white;font:600 12px system-ui;box-shadow:0 3px 12px #0003}
 button{pointer-events:auto;cursor:pointer;background:white;border:0;color:#a22228;border-radius:10px;padding:5px 10px;font:600 12px system-ui}
 .cursor,.ring,.focus{position:fixed;left:0;top:0;opacity:0}
 .cursor{transform:translate(73vw,42vh);opacity:1;filter:drop-shadow(0 3px 5px #12285850)}
 .cursor span{position:absolute;top:29px;left:20px;color:white;background:#1065dc;border-radius:5px 14px 14px 14px;padding:4px 9px;font:600 12px system-ui;white-space:nowrap}
 .focus{border:2px solid #1477f5;box-shadow:0 0 0 4px #1981fc28,0 0 14px #1675ee44;background:#1675ee0d;border-radius:9px}
 .ring{width:34px;height:34px;border:3px solid #197bfc;border-radius:50%}
 `;
    shadow.append(css);
    const layer = (name: string) => {
      const el = document.createElement("div");
      el.className = name;
      shadow.append(el);
      return el;
    };
    layer("frame");
    layer("focus");
    layer("ring");
    const arrow = layer("cursor");
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", "35");
    svg.setAttribute("height", "39");
    svg.setAttribute("viewBox", "0 0 30 34");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M2 2L26 18L15 20L10 30Z");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("fill", "#1065dc");
    path.setAttribute("stroke", "white");
    path.setAttribute("stroke-width", "2");
    svg.append(path);
    const tag = document.createElement("span");
    tag.textContent = "Mind IO";
    arrow.append(svg, tag);
    const indicator = layer("pill");
    const stopButton = document.createElement("button");
    stopButton.textContent = "Stop";
    indicator.append("Mind IO · Controlling this tab", stopButton);
    const stop = () => {
      if (!state) return;
      state.stopped = true;
      root.remove();
      void chrome.runtime.sendMessage({ type: "stop", id: req.task });
    };
    const esc = (e: KeyboardEvent) => {
      if (e.isTrusted && e.key === "Escape") stop();
    };
    window.addEventListener("keydown", esc, true);
    stopButton.onclick = stop;
    document.documentElement.append(root);
    state = host.mindIO = {
      owner: req.task,
      root,
      shadow,
      ids: new WeakMap(),
      seq: 0,
      stamp: "",
      stopped: false,
      entries: new Map(),
      url: "",
      esc,
    };
  }
  const s = state,
    sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const alive = () =>
    !s.stopped &&
    s.root.isConnected &&
    s.url === location.href &&
    req.stamp === s.stamp;
  function describe(el: HTMLElement, id: number): Control {
    const attr = (a: string) => el.getAttribute(a) || "";
    const type = attr("type"),
      role = attr("role") || type || el.localName;
    const labelledBy = attr("aria-labelledby")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 6)
      .map((key) =>
        (el.getRootNode() as Document | ShadowRoot)
          .getElementById(key)
          ?.textContent?.trim(),
      )
      .filter(Boolean)
      .join(" ");
    const tile = el.classList.contains(
      "docs-homescreen-templates-templateview",
    );
    const fieldLabel = (
      attr("aria-label") ||
      labelledBy ||
      (el as HTMLInputElement).labels?.[0]?.innerText ||
      attr("placeholder") ||
      attr("title")
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
    const label = (
      fieldLabel ||
      (tile &&
        el.querySelector<HTMLElement>(
          ".docs-homescreen-templates-templateview-title",
        )?.innerText) ||
      attr("data-tooltip") ||
      el.innerText ||
      (el.localName === "input" &&
        /^(submit|button|reset)$/i.test(type) &&
        (el as HTMLInputElement).value) ||
      el.querySelector("img[alt]")?.getAttribute("alt") ||
      attr("name") ||
      role
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
    const sensitive =
      /password|passcode|one.time|otp|credit.card|card.number|cc-|cvc|cvv|security.code|pin.code|secret|payment|routing.number/i.test(
        [
          role,
          type,
          attr("autocomplete"),
          attr("name"),
          attr("id"),
          label,
        ].join(" "),
      );
    const link = el.closest("a")?.href;
    return {
      id,
      role,
      label,
      sensitive,
      ...(fieldLabel &&
      !sensitive &&
      el.matches(
        "input,textarea,select,[role=textbox],[role=combobox],[role=radio],[role=checkbox]",
      )
        ? { fieldLabel }
        : {}),
      ...(!el.matches(":disabled,[aria-disabled=true]") &&
      (tile ||
        el.matches(
          "a[href],button,summary,[onclick],input[type=submit],input[type=button],input[type=checkbox],input[type=radio],[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=checkbox],[role=switch],[role=radio]",
        ) ||
        (el.hasAttribute("tabindex") &&
          getComputedStyle(el).cursor === "pointer"))
        ? { clickable: true }
        : {}),
      ...(el.matches(
        'input:not([readonly]):not(:disabled):is([type="search"],[type="text"],:not([type]))',
      ) &&
      (/\bsearch\b/i.test(label) || role === "searchbox" || type === "search")
        ? { searchField: true }
        : {}),
      ...(link
        ? {
            link: link.slice(0, 2048),
            popup: el.closest("a")?.target === "_blank",
          }
        : {}),
      ...(el.tagName === "SELECT"
        ? {
            options: Array.from((el as HTMLSelectElement).options)
              .slice(0, 25)
              .map((o) => o.text.slice(0, 70)),
          }
        : {}),
    };
  }
  if (req.mode === "observe") {
    let changed = performance.now();
    const observer = new MutationObserver(() => (changed = performance.now()));
    observer.observe(document.documentElement, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    const start = changed;
    try {
      while (performance.now() - start < 1600) {
        const resources = performance.getEntriesByType(
          "resource",
        ) as PerformanceResourceTiming[];
        if (
          document.readyState === "complete" &&
          performance.now() -
            Math.max(changed, resources.at(-1)?.responseEnd || 0) >
            120
        )
          break;
        await sleep(60);
      }
    } finally {
      observer.disconnect();
    }
    if (s.stopped) return { error: "Stopped" };
    s.entries.clear();
    s.stamp = crypto.randomUUID();
    s.url = location.href;
    let text = "",
      visual = false,
      wall = false,
      visited = 0;
    const collect = (
      doc: Document | ShadowRoot,
      frames: HTMLIFrameElement[],
    ) => {
      if (frames.length > 5) return;
      const box = "body" in doc ? doc.body : null;
      text += (
        "\n" + (box?.innerText ?? doc.textContent ?? "").slice(0, 6000)
      ).slice(0, Math.max(0, 8000 - text.length));
      for (const node of doc.querySelectorAll<HTMLElement>("*")) {
        if (++visited > 16000 || s.entries.size >= 140) break;
        if (node === s.root) continue;
        if (node.shadowRoot) collect(node.shadowRoot, frames);
        if (node.localName === "iframe") {
          const f = node as HTMLIFrameElement;
          if (f.contentDocument?.body)
            collect(f.contentDocument, [...frames, f]);
          else if (
            /captcha/i.test(f.title + f.src) &&
            f.getBoundingClientRect().height > 50
          )
            wall = true;
          else visual = true;
        }
        if (
          !node.matches(
            "a[href],button,input,textarea,select,summary,[role],[contenteditable=true],[tabindex],canvas,video,[onclick],.docs-homescreen-templates-templateview",
          )
        )
          continue;
        const r = node.getBoundingClientRect(),
          style = getComputedStyle(node);
        if (
          !r.width ||
          !r.height ||
          style.visibility === "hidden" ||
          style.opacity === "0" ||
          node.closest("[inert],[aria-hidden=true]")
        )
          continue;
        if (node.matches("canvas,video")) visual = true;
        if (
          node.matches("input[type=password],input[autocomplete=one-time-code]")
        )
          wall = true;
        const id = s.ids.get(node) ?? ++s.seq;
        s.ids.set(node, id);
        s.entries.set(id, { el: node, info: describe(node, id), frames });
      }
    };
    collect(document, []);
    wall =
      wall ||
      /verify (?:you are|you're) (?:a )?human|complete (?:the )?captcha|sign in to continue|log in to continue|verify your identity/i.test(
        text,
      );
    // A template tile may wrap its own button with the same accessible
    // name. Expose the nested action once, keeping separate tiles distinct.
    const entries = [...s.entries.values()];
    const controls = entries
      .filter(
        (entry) =>
          !(
            entry.info.clickable &&
            entry.el.classList.contains(
              "docs-homescreen-templates-templateview",
            ) &&
            entries.some(
              (child) =>
                child !== entry &&
                child.info.clickable &&
                child.info.label === entry.info.label &&
                entry.el.contains(child.el),
            )
          ),
      )
      .map((entry) => entry.info);
    return {
      snapshot: {
        url: s.url,
        stamp: s.stamp,
        text,
        wall,
        visual,
        controls,
      },
    };
  }
  if (!alive() || !req.action) return { error: "Stale observation" };
  const a = req.action;
  if (a.action === "scroll") {
    if (req.mode === "prepare")
      window.scrollBy({ top: a.dy, behavior: "instant" });
    return {};
  }
  if (!("id" in a)) return {};
  const ent = s.entries.get(a.id);
  if (!ent || ent.info.sensitive)
    return { error: "Unknown or sensitive control" };
  const el = ent.el;
  if (
    req.expectedQuery !== undefined &&
    (!ent.info.searchField ||
      (el as HTMLInputElement).value !== req.expectedQuery)
  )
    return { error: "Search text changed" };
  function locate(entry: Entry): Point | undefined {
    const { el, frames, info } = entry;
    if (
      !el.isConnected ||
      frames.some((f) => !f.isConnected || !f.contentDocument) ||
      el.matches(":disabled,[aria-disabled=true]") ||
      JSON.stringify(describe(el, info.id)) !== JSON.stringify(info)
    )
      return;
    const rect = el.getBoundingClientRect();
    let x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    const tree = el.getRootNode() as Document | ShadowRoot;
    const hit = tree.elementFromPoint(x, y);
    if (!hit || !(el === hit || el.contains(hit))) return;
    let parent: Document | ShadowRoot = tree;
    while ("host" in parent) {
      const outer: Element = parent.host;
      parent = outer.getRootNode() as Document | ShadowRoot;
      if (parent.elementFromPoint(x, y) !== outer) return;
    }
    for (const f of [...frames].reverse()) {
      const box = f.getBoundingClientRect();
      x += box.left + f.clientLeft;
      y += box.top + f.clientTop;
      if (f.ownerDocument.elementFromPoint(x, y) !== f) return;
    }
    return { x, y };
  }
  if (req.mode === "prepare" && !locate(ent))
    el.scrollIntoView({
      block: "center",
      inline: "nearest",
      behavior: "instant",
    });
  const point = locate(ent),
    end = a.action === "drag" ? locate(s.entries.get(a.to) ?? ent) : undefined;
  if (
    !point ||
    (a.action === "drag" &&
      (!end || !s.entries.has(a.to) || s.entries.get(a.to)?.info.sensitive))
  )
    return { error: "Control moved or covered" };
  const { x, y } = point,
    r = el.getBoundingClientRect();
  if (req.mode === "prepare" || req.mode === "preview") {
    const ms =
      req.speed === "Fast" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : req.speed === "Slow"
          ? 550
          : 320;
    const get = (cls: string) =>
      s.shadow.querySelector<HTMLElement>("." + cls)!;
    const focus = get("focus"),
      cursor = get("cursor"),
      ring = get("ring");
    Object.assign(focus.style, {
      left: x - r.width / 2 - 3 + "px",
      top: y - r.height / 2 - 3 + "px",
      width: r.width + 6 + "px",
      height: r.height + 6 + "px",
      opacity: "1",
      background: a.action === "type" ? "#2885ff22" : "#1675ee0d",
    });
    Object.assign(cursor.style, {
      transition: "transform " + ms + "ms ease-in-out",
      transform: "translate(" + (x - 2) + "px," + (y - 2) + "px)",
      opacity: "1",
    });
    if (req.mode === "preview") return { point };
    await sleep(ms ? ms + 70 : 30);
    if (!alive() || JSON.stringify(locate(ent)) !== JSON.stringify(point))
      return { error: "Control changed" };
    if (ms) {
      Object.assign(ring.style, { left: x - 16 + "px", top: y - 16 + "px" });
      ring.animate(
        [
          { opacity: 1, transform: "scale(.3)" },
          { opacity: 0, transform: "scale(1.7)" },
        ],
        { duration: 420 },
      );
    }
    if (a.action === "type" || a.action === "key") {
      if (
        a.action === "type" &&
        !el.matches(
          "input:not([type=file]):not([type=hidden]),textarea,[contenteditable=true]",
        )
      )
        return { error: "Not editable" };
      el.focus({ preventScroll: true });
      if (a.action === "type") {
        if (el.isContentEditable) {
          const sel = el.ownerDocument.getSelection();
          sel?.selectAllChildren(el);
        } else (el as HTMLInputElement).select();
      }
    }
  }
  if (!alive() || JSON.stringify(locate(ent)) !== JSON.stringify(point))
    return { error: "Target changed" };
  if (["type", "key"].includes(a.action) && !el.matches(":focus"))
    return { error: "Focus changed" };
  if (
    req.expectedQuery !== undefined &&
    (el as HTMLInputElement).value !== req.expectedQuery
  )
    return { error: "Search text changed" };
  if (req.mode === "fallback") {
    const mouse = (name: string, target = el) =>
      target.dispatchEvent(
        new MouseEvent(name, {
          bubbles: true,
          cancelable: true,
          composed: true,
          clientX: x,
          clientY: y,
        }),
      );
    switch (a.action) {
      case "upload": {
        if (!el.matches("input[type=file]") || !req.file)
          return { error: "File control required" };
        const dt = new DataTransfer();
        const bytes = Uint8Array.from(atob(req.file.data), (c) =>
          c.charCodeAt(0),
        );
        dt.items.add(new File([bytes], req.file.name, { type: req.file.type }));
        (el as HTMLInputElement).files = dt.files;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        break;
      }
      case "click":
        el.click();
        break;
      case "doubleClick":
        el.click();
        if (alive() && el.isConnected) {
          el.click();
          mouse("dblclick");
        }
        break;
      case "rightClick":
        mouse("contextmenu");
        break;
      case "hover":
        mouse("mouseover");
        mouse("mousemove");
        break;
      case "key":
        for (const type of ["keydown", "keyup"])
          el.dispatchEvent(
            new KeyboardEvent(type, {
              key: a.value,
              bubbles: true,
              cancelable: true,
            }),
          );
        break;
      case "drag":
        mouse("mousedown");
        mouse("mousemove", s.entries.get(a.to)!.el);
        mouse("mouseup", s.entries.get(a.to)!.el);
        break;
      case "select": {
        if (el.tagName !== "SELECT") return { error: "Expected dropdown" };
        const opt = Array.from((el as HTMLSelectElement).options).find(
          (o) => !o.disabled && (o.text === a.value || o.value === a.value),
        );
        if (!opt) return { error: "Option unavailable" };
        opt.selected = true;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        break;
      }
      case "type": {
        if (el.isContentEditable) el.textContent = a.value;
        else
          Object.getOwnPropertyDescriptor(
            Object.getPrototypeOf(el),
            "value",
          )?.set?.call(el, a.value);
        el.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            data: a.value,
            composed: true,
          }),
        );
        el.dispatchEvent(new Event("change", { bubbles: true }));
        break;
      }
    }
  }
  return { point, end };
}
