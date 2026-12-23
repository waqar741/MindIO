// The words of one page, for a question about it. Nothing is changed.
export type PageText = {
  title: string;
  text: string;
  links: { name: string; to: string }[];
  // True if the page holds more than was taken.
  cut: boolean;
};
// Serialized by chrome.scripting, so everything it needs is inside.
export function readPage(origin: string): PageText | undefined {
  if (location.origin !== origin) return;
  const tidy = (x: string) =>
    x
      .replace(/[^\S\n]+/g, " ")
      .replace(/ ?\n ?/g, "\n")
      .replace(/\n{2,}/g, "\n")
      .trim();
  const shown = (e: HTMLElement) =>
    e.checkVisibility ? e.checkVisibility() : !!e.getClientRects().length;
  const all = tidy(document.body?.innerText ?? "");
  // The part that holds most of the words. Menus and footers are left out.
  const parts = [
    ...document.querySelectorAll<HTMLElement>("main,[role=main],article"),
  ]
    .filter(shown)
    .map((e) => ({ e, text: tidy(e.innerText) }))
    .sort((a, b) => b.text.length - a.text.length);
  const best =
    parts[0] && parts[0].text.length > Math.min(400, all.length * 0.4)
      ? parts[0]
      : undefined;
  let text = best?.text ?? "";
  if (!best) {
    // Without a marked main part, take out what is marked as something else.
    const other = [
      ...document.querySelectorAll<HTMLElement>(
        "nav,footer,[role=navigation],[role=contentinfo],[aria-hidden=true]",
      ),
    ].filter(shown);
    text = all;
    for (const e of other) {
      const t = tidy(e.innerText);
      if (t.length > 20 && t.length < all.length * 0.8)
        text = text.replace(t, "\n");
    }
    text = tidy(text);
    if (text.length < 80) text = all;
  }
  const seen = new Set<string>();
  const links: PageText["links"] = [];
  for (const a of (best?.e ?? document).querySelectorAll<HTMLAnchorElement>(
    "a[href]",
  )) {
    if (links.length >= 80) break;
    if (!/^https?:$/.test(a.protocol) || !shown(a)) continue;
    const name = tidy(a.innerText || a.getAttribute("aria-label") || "")
      .replace(/\n/g, " ")
      .slice(0, 100);
    // The part after "?" can hold private codes.
    const to = (a.origin === origin ? "" : a.origin) + a.pathname.slice(0, 160);
    if (!name || seen.has(to)) continue;
    seen.add(to);
    links.push({ name, to });
  }
  const most = 120000;
  return {
    title: document.title.slice(0, 200),
    text: text.slice(0, most),
    links,
    cut: text.length > most,
  };
}
