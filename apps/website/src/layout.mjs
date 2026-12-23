const mark = `<svg class="mark" viewBox="14 24 74 68" aria-hidden="true"><path d="M20 32H58M20 52H43M20 72H34L46 84L82 36"/></svg>`;
const brand = `<a class="brand" href="/">${mark}<span>Tykdo</span></a>`;
export function layout(page, site, { uses }) {
  const url = site.url + page.path;
  const hidden = page.hide || site.url.endsWith(".example");
  const here = (path) => (page.path === path ? ' aria-current="page"' : "");
  const jobs = uses.map((u) => `<a href="/uses/${u.id}/"${here(`/uses/${u.id}/`)}><b>${u.name}</b><span>${u.short}</span></a>`).join("");
  const links = `<a href="/safety/"${here("/safety/")}>Safety</a><a href="/ai-options/"${here("/ai-options/")}>AI options</a><a href="/support/"${here("/support/")}>Help</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page.title}</title>
<meta name="description" content="${page.description}">
${hidden ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Tykdo">
<meta property="og:title" content="${page.title}">
<meta property="og:description" content="${page.description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${site.url}/share.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Tykdo, forms filled from your details">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#15234a">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/fonts/besley.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/hanken.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${site.css}">
<script src="${site.js}" defer></script>
${page.data ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": page.data }).replaceAll("<", "\\u003c")}</script>` : ""}
</head>
<body>
<a class="skip" href="#main">Skip to the text</a>
<div class="stage${page.panel ? "" : " alone"}"><div class="page">
<header class="top">${brand}
<nav class="wide" aria-label="Main"><details class="drop" data-menu><summary>What it does</summary><div class="sheet">${jobs}</div></details>${links}</nav>
<a class="btn get" href="/install/"${here("/install/")}>Get Tykdo</a>
<details class="phone" data-menu data-lock><summary aria-label="Menu"><i></i><i></i></summary><nav class="sheet" aria-label="Menu">${uses.map((u) => `<a href="/uses/${u.id}/"${here(`/uses/${u.id}/`)}>${u.name}</a>`).join("")}<hr>${links}</nav></details>
</header>
<main id="main" tabindex="-1">${page.body}</main></div>
${page.panel ? `<aside class="dock" aria-label="Example of the Tykdo panel"><div class="docked"><div class="dockbar">${mark}<b>Tykdo</b></div><div class="scenes" data-scenes>${page.panel}</div><a class="btn" href="/install/">Get Tykdo</a></div></aside>` : ""}</div>
<footer class="foot">${footer(uses, site)}</footer>
</body>
</html>
`;
}
import { backdrop, ready } from "./art.mjs";
function footer(uses, site) {
  return `${backdrop("footer")}<div class="ends"><nav aria-label="Jobs"><h2>What it does</h2>${uses.map((u) => `<a href="/uses/${u.id}/">${u.name}</a>`).join("")}</nav><nav aria-label="Use it"><h2>Use it</h2><a href="/install/">Install</a><a href="/ai-options/">AI options</a><a href="/support/">Help</a><a href="/changelog/">What is new</a></nav><nav aria-label="Rules"><h2>Rules</h2><a href="/safety/">Safety</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></nav>
${ready("footer") ? "" : `<button type="button" class="tickbox" data-tickbox aria-pressed="true" aria-label="Job done"><svg viewBox="14 24 74 68" aria-hidden="true"><path d="M20 32H58"/><path d="M20 52H43"/><path d="M20 72H34L46 84L82 36" pathLength="1"/></svg></button>`}</div>
<p class="small">© <span data-year>2026</span> ${site.publisher || "Tykdo"}. Names of other products belong to their owners.</p>`;
}
