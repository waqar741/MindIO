import type { Upload } from "../shared/types";
import type { Action } from "../tools/actions";
// What a person can see about a form field. Never set for sensitive fields.
export type Field = {
  kind: "text" | "long" | "select" | "radio" | "checkbox" | "custom";
  type?: string;
  value?: string;
  checked?: boolean;
  required?: boolean;
  locked?: boolean;
  group?: string;
  section?: string;
  set?: string;
  auto?: string;
  max?: number;
  pattern?: string;
  options?: string[];
  error?: string;
};
export type Control = {
  field?: Field;
  inView?: boolean;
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
  // Pressing this sends the form it belongs to.
  submits?: boolean;
};
export type Snapshot = {
  url: string;
  lang?: string;
  stamp: string;
  controls: Control[];
  omitted?: number;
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
  off?: () => void;
};
export type Input = {
  file?: Upload;
  expectedQuery?: string;
  task: string;
  origin: string;
  mode:
    | "observe"
    | "preview"
    | "prepare"
    | "fallback"
    | "clear"
    | "check"
    | "fill"
    | "values"
    | "record";
  fills?: { id: number; value: string }[];
  stamp?: string;
  action?: Action;
  speed?: string;
};
export type Filled = { id: number; ok: boolean; now: string; error?: string };
export type Result = {
  filled?: Filled[];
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
      state.off?.();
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
      state.off?.();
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
      state.off?.();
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
  const tidy = (text: string | null | undefined, max = 120) =>
    (text || "").replace(/\s+/g, " ").trim().slice(0, max);
  const fieldSelector =
    "input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]):not([type=file]),select,textarea,[contenteditable=true],[role=textbox],[role=combobox],[role=radio],[role=checkbox],[role=switch]";
  const shown = (el: Element) => {
    const r = el.getBoundingClientRect(),
      style = getComputedStyle(el);
    return (
      r.width > 0 &&
      r.height > 0 &&
      style.visibility !== "hidden" &&
      style.opacity !== "0"
    );
  };
  // Styled radios and checkboxes often hide the native input behind its label.
  const surface = (el: HTMLElement): HTMLElement => {
    if (shown(el) || !el.matches("input[type=radio],input[type=checkbox]"))
      return el;
    const label = (el as HTMLInputElement).labels?.[0];
    return label && shown(label) ? label : el;
  };
  // A label wrapped around a dropdown must not absorb all of its choices.
  function labelText(label: HTMLElement | undefined) {
    if (!label?.querySelector("select,textarea,datalist"))
      return label?.innerText;
    const copy = label.cloneNode(true) as HTMLElement;
    for (const inner of copy.querySelectorAll(
      "select,textarea,datalist,script,style",
    ))
      inner.remove();
    return copy.textContent;
  }
  // Text printed just before a field, used only when it has no real label.
  function nearby(el: HTMLElement) {
    let node: Element | null = el;
    for (let up = 0; node && up < 3; up++) {
      let before: Node | null = node.previousSibling;
      while (before) {
        if (
          before.nodeType === 1 &&
          ((before as Element).matches(fieldSelector) ||
            (before as Element).querySelector(fieldSelector))
        )
          return "";
        const text =
          before.nodeType === 1 && /^(SCRIPT|STYLE)$/.test(before.nodeName)
            ? ""
            : tidy(before.textContent);
        if (text) return text;
        before = before.previousSibling;
      }
      node = node.parentElement;
      if (!node || node.matches("form,fieldset,body")) return "";
    }
    return "";
  }
  const refs = (el: Element, name: string) =>
    (el.getAttribute(name) || "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 4)
      .map(
        (key) =>
          (el.getRootNode() as Document | ShadowRoot).getElementById?.(key)
            ?.textContent,
      )
      .join(" ");
  function current(el: HTMLElement) {
    if (el.tagName === "SELECT") {
      const select = el as HTMLSelectElement;
      const option = select.options[select.selectedIndex];
      return option && option.value !== "" ? tidy(option.text, 300) : "";
    }
    if (el.matches("input,textarea"))
      return (el as HTMLInputElement).value.slice(0, 5000);
    return (el.innerText || "").trim().slice(0, 5000);
  }
  const ticked = (el: HTMLElement) =>
    el.localName === "input"
      ? (el as HTMLInputElement).checked
      : el.getAttribute("aria-checked") === "true";
  function details(el: HTMLElement): Field | undefined {
    if (!el.matches(fieldSelector)) return;
    const input = el as HTMLInputElement;
    const type = el.localName === "input" ? input.type : "";
    const role = el.getAttribute("role") || "";
    const kind: Field["kind"] =
      el.tagName === "SELECT"
        ? "select"
        : type === "radio" || role === "radio"
          ? "radio"
          : type === "checkbox" || /^(checkbox|switch)$/.test(role)
            ? "checkbox"
            : (role === "combobox" && !input.list) ||
                el.getAttribute("aria-haspopup") === "listbox" ||
                /^(color|range)$/.test(type)
              ? "custom"
              : el.localName === "textarea" || el.isContentEditable
                ? "long"
                : "text";
    const wrap = el.closest("fieldset,[role=radiogroup],[role=group]");
    const group = wrap
      ? tidy(
          wrap.querySelector(":scope > legend")?.textContent ||
            wrap.getAttribute("aria-label") ||
            refs(wrap, "aria-labelledby"),
        )
      : "";
    let section = "";
    for (
      let node: Element | null = el, up = 0;
      node && up < 6 && !section;
      node = node.parentElement, up++
    ) {
      let before = node.previousElementSibling;
      for (let i = 0; before && i < 40 && !section; i++) {
        const heading = before.matches("h1,h2,h3,h4,h5,h6,[role=heading]")
          ? before
          : [...before.querySelectorAll("h1,h2,h3,h4,h5,h6,[role=heading]")].at(
              -1,
            );
        section = tidy(heading?.textContent, 80);
        before = before.previousElementSibling;
      }
    }
    // Chrome sets :user-invalid once a person or a submit has tried the field.
    let refused = false;
    try {
      refused = el.matches(":user-invalid");
    } catch {
      /* older Chrome */
    }
    const invalid =
      refused || el.getAttribute("aria-invalid") === "true"
        ? tidy(
            refs(el, "aria-errormessage") ||
              refs(el, "aria-describedby") ||
              input.validationMessage ||
              "Marked invalid by the page",
          )
        : "";
    const auto = tidy(el.getAttribute("autocomplete"), 60);
    const options =
      el.tagName === "SELECT"
        ? Array.from((el as unknown as HTMLSelectElement).options)
            .filter((o) => !o.disabled && o.value !== "" && o.text.trim())
            .slice(0, 400)
            .map((o) => tidy(o.text, 300))
        : undefined;
    return {
      kind,
      ...(type ? { type } : {}),
      ...(kind === "radio" || kind === "checkbox"
        ? { checked: ticked(el) }
        : { value: current(el) }),
      ...(input.required || el.getAttribute("aria-required") === "true"
        ? { required: true }
        : {}),
      ...(el.matches(":disabled,[aria-disabled=true],[aria-readonly=true]") ||
      (kind !== "select" && kind !== "custom" && input.readOnly)
        ? { locked: true }
        : {}),
      ...(group ? { group } : {}),
      ...(section ? { section } : {}),
      ...(kind === "radio" && input.name ? { set: input.name } : {}),
      ...(auto && !/^(on|off)$/i.test(auto) ? { auto } : {}),
      ...(input.maxLength > 0 ? { max: input.maxLength } : {}),
      ...(input.pattern ? { pattern: input.pattern.slice(0, 200) } : {}),
      ...(options ? { options } : {}),
      ...(invalid ? { error: invalid } : {}),
    };
  }
  // Field contents and scroll position change while a form is being filled.
  // They do not change which control was reviewed.
  const identity = ({ field: _f, inView: _v, ...rest }: Control) =>
    JSON.stringify(rest);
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
      labelText((el as HTMLInputElement).labels?.[0]) ||
      (!el.matches(
        "input[type=radio],input[type=checkbox],[role=radio],[role=checkbox]",
      ) && el.matches(fieldSelector)
        ? nearby(el)
        : "") ||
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
    const words = [
      role,
      type,
      attr("autocomplete"),
      attr("name"),
      attr("id"),
      label,
    ].join(" ");
    // A postal PIN code and a company secretary are ordinary form details.
    const postal = /\b(pin|postal|post|zip)[ _-]?code\b|\bpincode\b/i.test(
      label,
    );
    const sensitive =
      type === "password" ||
      /password|passcode|one.time|(?:^|[^a-z])otp|credit.card|card.number|\bcc-|\bcvc|\bcvv|security.code|secret(?!ar)|payment(?![ _-]?terms)|routing.number/i.test(
        words,
      ) ||
      (!postal && /\bpin\b|\bpin[ _-]?(number|no)\b/i.test(words));
    const field = sensitive ? undefined : details(el);
    const link = el.closest("a")?.href;
    const box = surface(el).getBoundingClientRect();
    return {
      id,
      role,
      label,
      sensitive,
      ...(field ? { field } : {}),
      ...(box.bottom > 0 && box.top < innerHeight ? { inView: true } : {}),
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
      ...(el.matches("button,input[type=submit],input[type=image]") &&
      (el as HTMLButtonElement).form &&
      /^(submit|image)$/.test((el as HTMLButtonElement).type) &&
      !el.closest("[role=search]") &&
      !(el as HTMLButtonElement).form!.querySelector("input[type=search]")
        ? { submits: true }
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
      visited = 0,
      locked = false;
    const found: { el: HTMLElement; frames: HTMLIFrameElement[] }[] = [];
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
        if (++visited > 30000 || found.length >= 3000) break;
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
        if (
          !shown(surface(node)) ||
          node.closest("[inert]") ||
          surface(node).closest("[aria-hidden=true]")
        )
          continue;
        if (node.matches("canvas,video")) visual = true;
        if (node.matches("input[autocomplete=one-time-code]")) wall = true;
        if (node.matches("input[type=password]")) locked = true;
        found.push({ el: node, frames });
      }
    };
    collect(document, []);
    // Large menus must never push the form out of view. Keep fields first,
    // then buttons, then what is on screen, and restore page order after.
    const rank = (el: HTMLElement) => {
      if (el.matches(fieldSelector + ",input[type=file]")) return 0;
      if (
        el.matches(
          "button,input,summary,[role=button],[role=tab],[role=menuitem],[role=option],[role=switch],.docs-homescreen-templates-templateview",
        )
      )
        return 1;
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight ? 2 : 3;
    };
    const kept = new Set(
      found
        .map((x, order) => ({ x, order, rank: rank(x.el) }))
        .sort((a, b) => a.rank - b.rank || a.order - b.order)
        .slice(0, 400)
        .map((v) => v.x),
    );
    for (const x of found) {
      if (!kept.has(x)) continue;
      const id = s.ids.get(x.el) ?? ++s.seq;
      s.ids.set(x.el, id);
      s.entries.set(id, {
        el: x.el,
        info: describe(x.el, id),
        frames: x.frames,
      });
    }
    // A sign-in page stops the task. A longer form that also asks for a new
    // password does not: only the password itself is left to the person.
    wall =
      wall ||
      (locked &&
        [...s.entries.values()].filter(
          ({ info }) =>
            info.field &&
            !info.searchField &&
            /^(text|long|select)$/.test(info.field.kind),
        ).length < 3) ||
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
        lang: tidy(document.documentElement.lang, 20),
        stamp: s.stamp,
        text,
        wall,
        visual,
        controls,
        ...(found.length > kept.size
          ? { omitted: found.length - kept.size }
          : {}),
      },
    };
  }
  if (req.mode === "record") {
    if (s.off) return {};
    s.shadow.querySelector(".pill")!.firstChild!.textContent =
      "Mind IO · Recording your steps";
    const written = new WeakMap<Element, string>();
    let entered = 0;
    const send = (
      el: HTMLElement,
      action: "click" | "type" | "select" | "key" | "check",
      value?: string,
    ) => {
      const c = describe(el, 0);
      if (c.sensitive) return;
      const group = c.field?.group || c.field?.section;
      const twins = [...s.entries.values()].filter(
        (x) =>
          x.info.label === c.label &&
          x.info.role === c.role &&
          (x.info.field?.group || x.info.field?.section) === group,
      );
      const nth = Math.max(
        0,
        twins.findIndex((x) => x.el === el),
      );
      void chrome.runtime
        .sendMessage({
          type: "recorded",
          id: req.task,
          move: {
            action,
            label: c.label,
            role: c.role.slice(0, 80),
            ...(group ? { group } : {}),
            ...(nth ? { nth } : {}),
            ...(value === undefined ? {} : { value }),
          },
        })
        .catch(() => {});
    };
    const target = (e: Event, selector: string) =>
      (e.composedPath()[0] as Element | undefined)?.closest?.<HTMLElement>(
        selector,
      );
    const note = (el: HTMLElement) => {
      const field = details(el);
      if (!field || el.matches("input[type=file]")) return;
      if (field.kind === "radio" || field.kind === "checkbox")
        return send(el, "check", String(ticked(el)));
      const value = current(el);
      if (written.get(el) === value) return;
      written.set(el, value);
      send(el, field.kind === "select" ? "select" : "type", value);
    };
    const onChange = (e: Event) => {
      const el = target(e, fieldSelector);
      if (e.isTrusted && el) note(el);
    };
    const onLeave = (e: Event) => {
      const el = target(e, "[contenteditable=true]");
      if (e.isTrusted && el) note(el);
    };
    const onKey = (e: KeyboardEvent) => {
      if (!e.isTrusted || e.key !== "Enter" || e.shiftKey) return;
      const el = target(e, "input");
      if (
        !el ||
        /^(checkbox|radio|submit|button)$/.test((el as HTMLInputElement).type)
      )
        return;
      entered = performance.now();
      note(el);
      send(el, "key", "Enter");
    };
    const onClick = (e: MouseEvent) => {
      if (!e.isTrusted || performance.now() - entered < 150) return;
      const el = target(
        e,
        "a[href],button,summary,[onclick],input,select,textarea,label,[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=combobox],[tabindex]",
      );
      if (!el || el.matches("select,textarea,label,[contenteditable=true]"))
        return;
      if (
        el.matches("input") &&
        !/^(submit|button|image)$/.test((el as HTMLInputElement).type) &&
        el.getAttribute("role") !== "combobox"
      )
        return;
      send(el, "click");
    };
    window.addEventListener("change", onChange, true);
    window.addEventListener("focusout", onLeave, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("click", onClick, true);
    s.off = () => {
      window.removeEventListener("change", onChange, true);
      window.removeEventListener("focusout", onLeave, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("click", onClick, true);
    };
    return {};
  }
  if (req.mode === "fill" || req.mode === "values") {
    if (!alive()) return { error: "Stale observation" };
    const same = (a: string, b: string) =>
      a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();
    const yes = (v: string) => v === "true";
    const filled: Filled[] = [];
    const fail = (id: number, error: string) =>
      filled.push({ id, ok: false, now: "", error });
    const announce = (el: HTMLElement, value: string) => {
      el.dispatchEvent(
        new InputEvent("input", { bubbles: true, composed: true, data: value }),
      );
      el.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const read = (el: HTMLElement, field: Field) =>
      field.kind === "radio" || field.kind === "checkbox"
        ? String(ticked(el))
        : current(el);
    if (req.mode === "fill")
      for (const { id, value } of req.fills ?? []) {
        if (s.stopped) return { error: "Stopped" };
        const entry = s.entries.get(id),
          field = entry?.info.field;
        if (!entry || !field || entry.info.sensitive || !entry.el.isConnected)
          continue;
        const { el } = entry;
        const now = describe(el, id);
        if (identity(now) !== identity(entry.info) || !now.field) continue;
        if (now.field.locked || field.kind === "custom") continue;
        surface(el).scrollIntoView({ block: "center", behavior: "instant" });
        el.focus({ preventScroll: true });
        if (field.kind === "radio" || field.kind === "checkbox") {
          if (ticked(el) !== yes(value)) el.click();
        } else if (field.kind === "select") {
          const option = Array.from(
            (el as unknown as HTMLSelectElement).options,
          ).find((o) => !o.disabled && same(o.text, value));
          if (option && !option.selected) {
            option.selected = true;
            announce(el, value);
          }
        } else if (el.isContentEditable) {
          el.textContent = value;
          announce(el, value);
        } else {
          Object.getOwnPropertyDescriptor(
            Object.getPrototypeOf(el),
            "value",
          )?.set?.call(el, value);
          announce(el, value);
        }
        el.blur();
        await sleep(0);
      }
    // Let the page's own scripts react before trusting what a field shows.
    if (req.mode === "fill") await sleep(150);
    for (const { id, value } of req.fills ?? []) {
      const entry = s.entries.get(id),
        field = entry?.info.field;
      if (!entry || !field) fail(id, "This field can’t be filled");
      else if (!entry.el.isConnected) fail(id, "The page replaced this field");
      else {
        const now = read(entry.el, field);
        const bad = details(entry.el)?.error;
        const ok = same(now, value);
        filled.push({
          id,
          ok: ok && !bad,
          now,
          ...(!ok
            ? { error: now ? "The page shows something else" : "Not accepted" }
            : bad
              ? { error: bad }
              : {}),
        });
      }
    }
    return { filled };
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
      identity(describe(el, info.id)) !== identity(info)
    )
      return;
    const box = surface(el);
    const rect = box.getBoundingClientRect();
    let x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    const tree = el.getRootNode() as Document | ShadowRoot;
    const hit = tree.elementFromPoint(x, y);
    if (!hit || !(box === hit || box.contains(hit))) return;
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
