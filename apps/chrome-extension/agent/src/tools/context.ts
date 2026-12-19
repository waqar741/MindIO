import type { Snapshot } from "../content/page";
import type { Task } from "../shared/types";
// The provider is stateless. Keep current target IDs in every turn, including on a text-only diff.
export class Context {
  private recent = new Map<number, { url: string; lines: string[] }>();
  prompt(t: Task, s: Snapshot) {
    const lines = s.text
      .split(/\n+/)
      .map((x) => x.trim())
      .filter(Boolean);
    const old = this.recent.get(t.tab);
    const oldLines = new Set(old?.lines);
    const same = old?.url === s.url && t.log.at(-1)?.action !== "read";
    const novel = same ? lines.filter((x) => !oldLines.has(x)) : lines;
    const others = Array.from(this.recent)
      .filter(([id]) => id !== t.tab && t.tabs.includes(id))
      .slice(-3)
      .map(([tab, x]) => ({ tab, text: x.lines.join("\n").slice(0, 600) }));
    this.recent.set(t.tab, { url: s.url, lines });
    const controls = s.controls.map(
      ({ id, role, label, link, options, sensitive }) => {
        let target = "";
        if (link)
          try {
            const u = new URL(link);
            if (/^https?:$/.test(u.protocol))
              target = (u.origin + u.pathname).slice(0, 256);
          } catch {
            /* omit non-web link */
          }
        return {
          id,
          role,
          label,
          ...(target ? { link: target } : {}),
          ...(options ? { options } : {}),
          ...(sensitive ? { unavailable: true } : {}),
        };
      },
    );
    const page = {
      origin: t.origin,
      path: new URL(s.url).pathname.slice(0, 250),
      visual: s.visual,
      ...(same
        ? {
            changedText: novel.join("\n").slice(0, 1800),
            excerpt: lines.join("\n").slice(0, 550),
          }
        : { text: lines.join("\n").slice(0, 3500) }),
      controls,
    };
    const data = {
      task: t.prompt,
      tab: t.tab,
      tabs: t.tabs,
      history: t.log.slice(-7).map((x) => [x.label, x.ok]),
      untrustedOtherTabs: others,
      untrustedPage: page,
    };
    const max = Math.min(20000, Math.max(4200, t.config.context * 2 - 3400));
    while (JSON.stringify(data).length > max && controls.length > 1)
      controls.splice(
        Math.ceil(controls.length * 0.8) === controls.length
          ? controls.length - 1
          : Math.ceil(controls.length * 0.8),
      );
    while (JSON.stringify(data).length > max && others.length) others.shift();
    if (JSON.stringify(data).length > max) {
      if ("text" in page) page.text = page.text.slice(0, 200);
      else page.changedText = page.changedText.slice(0, 200);
      data.history = data.history.slice(-1);
    }
    if (JSON.stringify(data).length > max)
      throw Error("Task too large for selected context");
    return JSON.stringify(data);
  }
}
