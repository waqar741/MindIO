// Facts about one page, read by code. No judgement is made here.
export type SeoFacts = {
  url: string;
  asked?: string;
  status: number;
  error?: string;
  rendered: boolean;
  title: string;
  titles: number;
  description: string;
  descriptions: number;
  robots: string;
  canonical: string;
  canonicals: number;
  lang: string;
  viewport: boolean;
  icon: boolean;
  headings: { level: number; text: string }[];
  images: { total: number; noAlt: string[]; noSize: number };
  links: { internal: string[]; external: number; unnamed: number };
  social: { title: boolean; description: boolean; image: boolean };
  schema: string[];
  brokenSchema: number;
  hreflang: number;
  words: number;
  text: string;
  mixed: number;
  timing?: { firstByte: number; loaded: number; kb: number };
  raw?: { title: string; words: number; h1: number };
};
export type SiteFiles = { robots: number; blocksAll: boolean; sitemap: number };
export type SeoRequest =
  | { mode: "page"; origin: string }
  | { mode: "fetch"; origin: string; urls: string[] }
  | { mode: "links"; origin: string; urls: string[] }
  | { mode: "site"; origin: string };
export type SeoResult = {
  pages?: SeoFacts[];
  links?: { url: string; status: number }[];
  site?: SiteFiles;
  error?: string;
};
// Serialized by chrome.scripting, so everything it needs is inside.
export async function seo(req: SeoRequest): Promise<SeoResult> {
  if (location.origin !== req.origin) return { error: "Origin changed" };
  const get = async (url: string, method = "GET") => {
    // No cookies: read what a search engine would, and change nothing.
    return fetch(url, {
      method,
      credentials: "omit",
      signal: AbortSignal.timeout(12000),
      headers: { Accept: "text/html,*/*" },
    });
  };
  const wordsOf = (text: string) =>
    text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu)?.length ?? 0;
  const read = (doc: Document, url: string, status: number, live: boolean) => {
    const tidy = (x: string | null | undefined, max = 400) =>
      (x ?? "").replace(/\s+/g, " ").trim().slice(0, max);
    const meta = (name: string) =>
      [...doc.querySelectorAll<HTMLMetaElement>("meta")].filter(
        (m) =>
          (
            m.getAttribute("name") ||
            m.getAttribute("property") ||
            ""
          ).toLowerCase() === name,
      );
    const content = (name: string) => tidy(meta(name)[0]?.content);
    const body = doc.body?.cloneNode(true) as HTMLElement | undefined;
    for (const x of body?.querySelectorAll(
      "script,style,noscript,template,svg,nav,header,footer",
    ) ?? [])
      x.remove();
    // Adjacent blocks must not run together when tags are removed.
    for (const x of body?.querySelectorAll("*") ?? []) x.append(" ");
    const text = tidy(body?.textContent, 200000);
    const internal = new Set<string>();
    let external = 0,
      unnamed = 0,
      mixed = 0;
    for (const a of doc.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      let u: URL;
      try {
        u = new URL(a.getAttribute("href")!, url);
      } catch {
        continue;
      }
      if (!/^https?:$/.test(u.protocol)) continue;
      if (
        !tidy(a.textContent) &&
        !a.getAttribute("aria-label") &&
        !a.getAttribute("title") &&
        !a.querySelector("img[alt]:not([alt=''])")
      )
        unnamed++;
      u.hash = "";
      if (u.origin === req.origin) internal.add(u.href);
      else external++;
    }
    const images = [...doc.querySelectorAll<HTMLImageElement>("img")];
    if (url.startsWith("https:"))
      mixed = doc.querySelectorAll(
        "img[src^='http:'],script[src^='http:'],link[rel=stylesheet][href^='http:'],iframe[src^='http:']",
      ).length;
    const schema: string[] = [];
    let brokenSchema = 0;
    for (const x of doc.querySelectorAll("script[type='application/ld+json']"))
      try {
        const walk = (o: unknown) => {
          if (Array.isArray(o)) return o.forEach(walk);
          if (!o || typeof o !== "object") return;
          const type = (o as Record<string, unknown>)["@type"];
          for (const name of Array.isArray(type) ? type : [type])
            if (typeof name === "string") schema.push(name.slice(0, 60));
          walk((o as Record<string, unknown>)["@graph"]);
        };
        walk(JSON.parse(x.textContent ?? ""));
      } catch {
        brokenSchema++;
      }
    const canonical = [
      ...doc.querySelectorAll<HTMLLinkElement>("link[rel~=canonical]"),
    ];
    let canonicalUrl = canonical[0]?.getAttribute("href") ?? "";
    try {
      if (canonicalUrl) canonicalUrl = new URL(canonicalUrl, url).href;
    } catch {
      /* reported as it is */
    }
    const facts: SeoFacts = {
      url,
      status,
      rendered: live,
      title: tidy(doc.querySelector("head title")?.textContent ?? doc.title),
      titles: doc.querySelectorAll("head title").length,
      description: content("description"),
      descriptions: meta("description").length,
      robots: [content("robots"), content("googlebot")]
        .filter(Boolean)
        .join(", ")
        .toLowerCase(),
      canonical: canonicalUrl,
      canonicals: canonical.length,
      lang: tidy(doc.documentElement.lang, 20),
      viewport: !!content("viewport"),
      icon: !!doc.querySelector("link[rel~=icon]"),
      headings: [...doc.querySelectorAll("h1,h2,h3,h4,h5,h6")]
        .slice(0, 80)
        .map((h) => ({ level: +h.tagName[1], text: tidy(h.textContent, 160) })),
      images: {
        total: images.length,
        noAlt: images
          .filter(
            (i) =>
              !i.hasAttribute("alt") &&
              !/^(presentation|none)$/.test(i.getAttribute("role") ?? ""),
          )
          .map((i) =>
            tidy(
              (i.getAttribute("src") ?? "").split(/[?#]/)[0].split("/").at(-1),
              80,
            ),
          )
          .slice(0, 50),
        noSize: images.filter(
          (i) => !i.hasAttribute("width") || !i.hasAttribute("height"),
        ).length,
      },
      links: { internal: [...internal].slice(0, 400), external, unnamed },
      social: {
        title: !!content("og:title"),
        description: !!content("og:description"),
        image: !!content("og:image"),
      },
      schema: [...new Set(schema)].slice(0, 20),
      brokenSchema,
      hreflang: doc.querySelectorAll("link[rel~=alternate][hreflang]").length,
      words: wordsOf(text),
      text: text.slice(0, 3000),
      mixed,
    };
    return facts;
  };
  const parse = async (url: string): Promise<SeoFacts> => {
    try {
      const r = await get(url);
      if (new URL(r.url).origin !== req.origin)
        return {
          ...read(
            document.implementation.createHTMLDocument(""),
            url,
            r.status,
            false,
          ),
          error: "Redirects to another site",
        };
      const html = /html/i.test(r.headers.get("content-type") ?? "");
      const doc = new DOMParser().parseFromString(
        html ? (await r.text()).slice(0, 3_000_000) : "",
        "text/html",
      );
      return {
        ...read(doc, r.url, r.status, false),
        asked: url,
        ...(html ? {} : { error: "Not a web page" }),
      };
    } catch {
      return {
        ...read(document.implementation.createHTMLDocument(""), url, 0, false),
        error: "Could not be loaded",
      };
    }
  };
  if (req.mode === "page") {
    const url = location.href.split("#")[0];
    const facts = read(document, url, 200, true);
    const nav = performance.getEntriesByType(
      "navigation",
    )[0] as PerformanceNavigationTiming;
    if (nav?.loadEventEnd)
      facts.timing = {
        firstByte: Math.round(nav.responseStart),
        loaded: Math.round(nav.loadEventEnd),
        kb: Math.round(
          (
            performance.getEntriesByType(
              "resource",
            ) as PerformanceResourceTiming[]
          ).reduce((n, r) => n + r.transferSize, nav.transferSize) / 1024,
        ),
      };
    // Compare with the page before scripts run.
    const raw = await parse(url);
    if (!raw.error && raw.status === 200)
      facts.raw = {
        title: raw.title,
        words: raw.words,
        h1: raw.headings.filter((h) => h.level === 1).length,
      };
    return { pages: [facts] };
  }
  if (req.mode === "fetch")
    return { pages: await Promise.all(req.urls.map(parse)) };
  if (req.mode === "links")
    return {
      links: await Promise.all(
        req.urls.map(async (url) => {
          try {
            let r = await get(url, "HEAD");
            if (r.status === 405 || r.status === 501) r = await get(url);
            return { url, status: r.status };
          } catch {
            return { url, status: 0 };
          }
        }),
      ),
    };
  const robots = await get(req.origin + "/robots.txt").catch(() => undefined);
  const text = robots?.ok ? (await robots.text()).slice(0, 50000) : "";
  const listed = /^\s*sitemap:\s*(\S+)/im.exec(text)?.[1];
  let sitemap = 0;
  const place = listed ?? req.origin + "/sitemap.xml";
  try {
    sitemap =
      new URL(place).origin === req.origin
        ? (await get(place, "HEAD")).status
        : 200;
  } catch {
    /* reported as missing */
  }
  const everyone =
    /^\s*user-agent:\s*\*\s*$([\s\S]*?)(?=^\s*user-agent:|$(?![\s\S]))/im.exec(
      text,
    )?.[1];
  return {
    site: {
      robots: robots?.status ?? 0,
      blocksAll: /^\s*disallow:\s*\/\s*$/im.test(everyone ?? ""),
      sitemap,
    },
  };
}
