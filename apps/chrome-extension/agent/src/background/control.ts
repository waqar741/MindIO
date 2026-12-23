import { page, type Input, type Snapshot } from "../content/page";
import type { Task, Upload } from "../shared/types";
import { Guard, type Action, site } from "../tools/actions";
import { owned } from "./tabs";
export class Stale extends Error {}
export const sleep = (n: number) => new Promise((r) => setTimeout(r, n));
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
      if (origin !== t.origin)
        throw new Guard(
          "Destination changed. Attach the new site to continue.",
        );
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
  try {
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
  } finally {
    if (attached) await chrome.debugger.detach(target).catch(() => {});
  }
}
