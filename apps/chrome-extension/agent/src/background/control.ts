import { page, type Input, type Snapshot } from "../content/page";
import { pattern, type Task, type Upload } from "../shared/types";
import { Guard, type Action, site } from "../tools/actions";
import { inScope } from "../tools/autopilot";
import { owned } from "./tabs";
export class Stale extends Error {}
export const sleep = (n: number) => new Promise((r) => setTimeout(r, n));
// A page dialog freezes everything until someone answers it. When nobody is
// watching, close it with the answer that changes nothing, and report it.
type Dialog = { type: string; message: string };
const dialogs = new Map<number, (d: Dialog) => boolean>();
chrome.debugger?.onEvent.addListener((source, method, params) => {
  if (method !== "Page.javascriptDialogOpening" || !source.tabId) return;
  const answer = dialogs.get(source.tabId);
  if (!answer) return;
  void chrome.debugger
    .sendCommand({ tabId: source.tabId }, "Page.handleJavaScriptDialog", {
      accept: answer(params as Dialog),
    })
    .catch(() => {});
});
/** Loads an address even if the old page warns about unsaved text. */
export async function load(t: Task, url: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const target = { tabId: t.tab };
  let attached = false;
  if (t.config.trusted && t.config.auto)
    try {
      await chrome.debugger.attach(target, "1.3");
      attached = true;
      await chrome.debugger.sendCommand(target, "Page.enable");
      dialogs.set(
        t.tab,
        (d) => d.type === "beforeunload" || d.type === "alert",
      );
    } catch {
      /* load without it */
    }
  try {
    await chrome.tabs.update(t.tab, { url });
    // Give Chrome time to leave the old page before reading the new one.
    await sleep(400);
    for (let i = 0; i < 40 && attached; i++) {
      if ((await chrome.tabs.get(t.tab)).status === "complete") break;
      await sleep(250);
    }
  } finally {
    dialogs.delete(t.tab);
    if (attached) await chrome.debugger.detach(target).catch(() => {});
  }
}
export async function inject(
  t: Task,
  mode: Input["mode"],
  snap?: Snapshot,
  action?: Action,
  signal?: AbortSignal,
  file?: Upload,
  fills?: { id: number; value: string }[],
) {
  const tabId = t.tab;
  if (mode !== "clear") {
    const tab = await owned(t, tabId);
    if (
      !tab.url ||
      tab.pendingUrl ||
      site(tab.url, t.config) !== t.origin ||
      (snap && tab.url !== snap.url)
    )
      throw new Stale();
  }
  signal?.throwIfAborted();
  const [response] = await chrome.scripting.executeScript({
    target: { tabId },
    func: page,
    args: [
      {
        mode,
        ...(file ? { file } : {}),
        ...(fills ? { fills } : {}),
        ...(t.search && action?.action === "key"
          ? { expectedQuery: t.search.query }
          : {}),
        origin: t.origin,
        task: t.id,
        stamp: snap?.stamp ?? "",
        action: action ?? { action: "read" },
        speed: t.config.speed,
      },
    ],
  });
  signal?.throwIfAborted();
  if (!response?.result || response.result.error) throw new Stale();
  return response.result;
}
export async function observe(t: Task, signal: AbortSignal) {
  for (let i = 0; i < 8; i++) {
    signal.throwIfAborted();
    const tab = await owned(t, t.tab);
    if (tab.status === "complete" && !tab.pendingUrl) {
      if (!tab.url) throw new Guard("Page access lost. Attach the tab again.");
      const origin = site(tab.url, t.config);
      if (origin !== t.origin) {
        // Autopilot may follow only to sites named before it started.
        if (
          !t.config.auto ||
          !inScope(tab.url, t.origin, t.config) ||
          !(await chrome.permissions.contains({ origins: [pattern(origin)] }))
        )
          throw new Guard(
            "Destination changed. Attach the new site to continue.",
          );
        t.origin = origin;
        t.sites[t.tab] = origin;
      }
      try {
        return (await inject(t, "observe", undefined, undefined, signal))
          .snapshot!;
      } catch (e) {
        if (e instanceof Guard) throw e;
      }
    }
    await sleep(Math.min(120 * 2 ** i, 1300));
  }
  throw new Guard(
    "Page unavailable. Check site access or try once it finishes loading.",
  );
}
export async function perform(
  t: Task,
  s: Snapshot,
  a: Action,
  signal: AbortSignal,
  file?: Upload,
) {
  if (a.action === "read") return;
  if (a.action === "wait") {
    for (let i = 0; i < 6; i++) {
      await sleep(150 * 2 ** i);
      if (
        (await observe(t, signal)).controls.some((x) =>
          x.label.toLowerCase().includes(a.value.toLowerCase()),
        )
      )
        return;
    }
    throw new Stale();
  }
  if (a.action === "scroll") {
    await inject(t, "prepare", s, a, signal);
    return;
  }
  if (a.action === "upload") {
    if (!file || file.data.length > 7000000)
      throw new Guard("Choose a file in the side panel.");
    await inject(t, "prepare", s, a, signal);
    await inject(t, "fallback", s, a, signal, file);
    return;
  }
  const target = { tabId: t.tab };
  let attached = false;
  if (t.config.trusted && a.action !== "select") {
    try {
      await chrome.debugger.attach(target, "1.3");
      attached = true;
    } catch {
      /* fallback before any input */
    }
  }
  let asked: Dialog | undefined;
  try {
    if (attached && t.config.auto && a.action !== "screenshot") {
      dialogs.set(t.tab, (d) => {
        if (d.type !== "alert") asked = d;
        return d.type === "alert";
      });
      await chrome.debugger.sendCommand(target, "Page.enable");
    }
    // Chrome holds back clicks in a hidden tab, so let it act as if in front.
    if (attached && !(await chrome.tabs.get(t.tab)).active)
      await chrome.debugger
        .sendCommand(target, "Emulation.setFocusEmulationEnabled", {
          enabled: true,
        })
        .catch(() => {});
    const p = await inject(t, "prepare", s, a, signal);
    if (!attached && a.action === "screenshot")
      throw new Guard(
        "Screenshot requires trusted input and an available debugger.",
      );
    if (!attached) {
      await inject(t, "fallback", s, a, signal);
      return;
    }
    const verify = async () => {
      const now = await inject(t, "check", s, a, signal);
      if (JSON.stringify(now) !== JSON.stringify(p)) throw new Stale();
    };
    const command = async (name: string, args: Record<string, unknown>) => {
      signal.throwIfAborted();
      return chrome.debugger.sendCommand(target, name, args);
    };
    await verify();
    if (a.action === "screenshot") {
      const res = (await command("Page.captureScreenshot", {
        format: "jpeg",
        quality: 45,
        captureBeyondViewport: false,
      })) as { data: string };
      await verify();
      if (res.data.length > 1500000)
        throw new Guard("Image too large. Reduce the window size.");
      return "data:image/jpeg;base64," + res.data;
    }
    if (a.action === "type") {
      await command("Input.insertText", { text: a.value });
      return;
    }
    if (a.action === "key") {
      const key = a.value === "Space" ? " " : a.value;
      const code = {
        Enter: 13,
        Tab: 9,
        Backspace: 8,
        Escape: 27,
        Space: 32,
        Delete: 46,
        ArrowLeft: 37,
        ArrowRight: 39,
        ArrowUp: 38,
        ArrowDown: 40,
      }[a.value];
      for (const type of ["keyDown", "keyUp"])
        await command("Input.dispatchKeyEvent", {
          type,
          key,
          code: a.value,
          windowsVirtualKeyCode: code,
          ...(type === "keyDown" && key === "Enter" ? { text: "\r" } : {}),
        });
      return;
    }
    const button = a.action === "rightClick" ? "right" : "left";
    const mouse = (type: string, pos = p.point!, clickCount = 0, buttons = 0) =>
      command("Input.dispatchMouseEvent", {
        type,
        ...pos,
        button,
        buttons,
        clickCount,
      });
    await mouse("mouseMoved");
    if (a.action === "hover") return;
    await verify();
    for (let i = 1; i <= (a.action === "doubleClick" ? 2 : 1); i++) {
      if (i === 2) await verify();
      await mouse("mousePressed", p.point, i, button === "right" ? 2 : 1);
      if (p.end)
        for (let k = 1; k <= 8; k++)
          await mouse(
            "mouseMoved",
            {
              x: p.point!.x + ((p.end.x - p.point!.x) * k) / 8,
              y: p.point!.y + ((p.end.y - p.point!.y) * k) / 8,
            },
            0,
            1,
          );
      await mouse("mouseReleased", p.end ?? p.point, i);
    }
    if (attached && t.config.auto) await sleep(60);
  } finally {
    dialogs.delete(t.tab);
    if (attached) await chrome.debugger.detach(target).catch(() => {});
  }
  if (asked)
    throw new Guard(
      "The page asked “" +
        (asked.message || "Leave this page?").slice(0, 200) +
        "” and I chose Cancel. Do this step yourself, then resume.",
    );
}
