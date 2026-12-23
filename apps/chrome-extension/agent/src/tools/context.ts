import type { Snapshot } from "../content/page";
import type { Task } from "../shared/types";
import { compact } from "../providers/registry";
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
    // Without a graphics card, reading the page is most of the wait, and free
    // plans count every token. Controls are ranked below, so a short summary
    // still holds the useful part of a page.
    const local = compact(t.config);
    let hidden = s.omitted ?? 0;
    const wanted = new Set(
      t.prompt.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [],
    );
    const weight = (c: Snapshot["controls"][number]) =>
      (c.field ? 4 : c.link ? 0 : 2) +
      (c.inView ? 1 : 0) +
      ((c.label.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).some((w) =>
        wanted.has(w),
      )
        ? 3
        : 0);
    const weights = new Map(s.controls.map((c) => [c.id, weight(c)]));
    const controls = s.controls.map(
      ({ id, role, label, link, options, sensitive, field }) => {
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
          // Current state lets the model see finished work and errors.
          ...(field?.value
            ? { value: field.value.slice(0, 80) }
            : field?.value === "" && !field.locked
              ? { empty: true }
              : {}),
          ...(field?.checked !== undefined ? { checked: field.checked } : {}),
          ...(field?.required ? { required: true } : {}),
          ...(field?.locked ? { locked: true } : {}),
          ...(field?.group ? { group: field.group.slice(0, 60) } : {}),
          ...(field?.error ? { error: field.error.slice(0, 80) } : {}),
        };
      },
    );
    if (local) {
      // Unrelated links are the bulk of most pages. Keep a sample of them.
      let links = 0;
      const keep = controls.filter(
        (c) => weights.get(c.id)! > 1 || ++links <= 20,
      );
      hidden += controls.length - keep.length;
      // Small models act best on what they read first and last.
      keep.sort((a, b) => weights.get(b.id)! - weights.get(a.id)!);
      controls.splice(0, controls.length, ...keep);
    }
    // Parts that rarely change come first, so a local server can reuse the
    // work it did for the previous step.
    const page = {
      origin: t.origin,
      path: new URL(s.url).pathname.slice(0, 250),
      visual: s.visual,
      controls,
      hiddenControls: hidden,
      ...(same
        ? {
            changedText: novel.join("\n").slice(0, 1800),
            excerpt: lines.join("\n").slice(0, 550),
          }
        : { text: lines.join("\n").slice(0, local ? 900 : 3500) }),
    };
    const data = {
      ...(local ? {} : { task: t.prompt }),
      tab: t.tab,
      tabs: t.tabs,
      untrustedPage: page,
      untrustedOtherTabs: others,
      history: t.log.slice(-7).map((x) => [x.label, x.ok]),
      ...(local
        ? {
            task: t.prompt,
            next: "Choose the single next action that moves the task forward. History lists actions already done, so do not repeat them. Fill every empty field the task gives a value for before saving. A form may only appear after a click. Use blocked only when no control can help.",
          }
        : {}),
    };
    const max = Math.min(
      local ? 5000 + t.prompt.length : 20000,
      Math.max(4200, t.config.context * 2 - 3400),
    );
    // Drop the least useful controls, never simply the end of the page.
    let excess = JSON.stringify(data).length - max;
    if (excess > 0) {
      const drop = new Set<number>();
      for (const [index, c] of controls
        .map((c, i) => [i, c] as const)
        .sort(
          ([i, a], [j, b]) => weights.get(a.id)! - weights.get(b.id)! || j - i,
        )
        .slice(0, -1)) {
        if (excess <= -8) break;
        drop.add(index);
        excess -= JSON.stringify(c).length + 1;
      }
      page.hiddenControls += drop.size;
      controls.splice(
        0,
        controls.length,
        ...controls.filter((_, i) => !drop.has(i)),
      );
    }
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
