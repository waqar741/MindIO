import { backdrop, bare } from "./art.mjs";
import { mark, tick } from "./pages.mjs";
export function layout(page, site, { uses }) {
  const url = site.url + page.path;
  const hidden = page.hide || site.url.endsWith(".example");
  const here = (path) => (page.path === path ? ' aria-current="page"' : "");
  const brand = `<a class="brand tab" href="/"${here("/")}>${mark}<span>Tykdo</span></a>`;
  const inJobs = page.path.startsWith("/uses/");
  const jobs = `<div class="show" aria-hidden="true">${uses.map((u) => bare(u.id, u === (uses.find((x) => page.path.includes(x.id)) ?? uses[0]) ? "on" : "")).join("")}</div><div class="jobs"><i class="glide" aria-hidden="true"></i>${uses.map((u) => `<a href="/uses/${u.id}/"${here(`/uses/${u.id}/`)}><b>${u.name}</b><span>${u.short}</span></a>`).join("")}</div>`;
  const links = `<a class="tab" href="/safety/"${here("/safety/")}>Safety</a><a class="tab" href="/ai-options/"${here("/ai-options/")}>AI options</a><a class="tab" href="/support/"${here("/support/")}>Help</a>`;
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
<nav class="wide" aria-label="Main"><i class="glide" aria-hidden="true"></i><details class="drop" data-menu><summary class="tab${inJobs ? " here" : ""}">What it does</summary><div class="sheet">${jobs}</div></details>${links}</nav>
<a class="btn get" href="/install/"${here("/install/")}>Get Tykdo</a>
<details class="phone" data-menu data-lock><summary aria-label="Menu"><i></i><i></i></summary><nav class="sheet" aria-label="Menu">${uses.map((u) => `<a href="/uses/${u.id}/"${here(`/uses/${u.id}/`)}>${bare(u.id)}${u.name}</a>`).join("")}<div class="rest">${links.replaceAll(' class="tab"', "")}</div></nav></details>
</header>
<main id="main" tabindex="-1">${page.body}</main></div>
${page.panel ? `<aside class="dock" aria-label="Example of the Tykdo panel"><div class="docked"><div class="dockbar">${mark}<b>Tykdo</b></div>${page.tour ? `<nav class="tour" aria-label="On this page">${page.tour.map(([id, name]) => `<a href="#${id}">${tick()}<span>${name}</span></a>`).join("")}</nav>` : ""}<div class="scenes" data-scenes>${page.panel}</div><a class="btn" href="/install/">Get Tykdo</a></div></aside>` : ""}</div>
<footer class="foot">${footer(uses, site, page)}</footer>
${page.path === "/" ? popup : ""}
</body>
</html>
`;
}
/** The question the extension asks before a risky button. */
const popup = `<dialog class="ask-card" data-ask aria-labelledby="ask-title"><form method="dialog"><p class="who">${mark}Tykdo asks</p><h2 id="ask-title"></h2><p data-why></p><div class="answers"><button value="no">Leave it</button><button value="yes" class="yes">Approve once</button></div></form><div class="approved" aria-live="polite">${tick()}<p data-done></p></div></dialog>`;

const counted = [
  ["fill", "Forms filled"],
  ["sheet", "Rows worked through"],
  ["seo", "SEO checks"],
  ["repeat", "Recordings run"],
  ["read", "Pages read"],
  ["ask", "Times it asked you"],
];
function footer(uses, site, page) {
  const lines = [...(page.path === "/" ? counted.map(([k, n]) => [n, `<b data-tally="${k}">0</b>`]) : []), ["Cookies set", "<b>0</b>"], ["Trackers", "<b>0</b>"], ["To pay", "<b>Nothing</b>"]];
  return `<div class="close"><div><h2>Give it the boring form first</h2><p>One that you fill in every week. Tykdo fills it, you read it through, and you press Send.</p><p class="act"><a class="btn big" href="/install/">Get Tykdo</a></p></div>
<div class="slip"><div class="paper" data-paper><p>${mark}<b>Receipt</b></p><dl>${lines.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl><button type="button" data-tear hidden>Tear it off</button></div></div></div>
<div class="floor">${backdrop("footer")}<div class="ends"><nav aria-label="Jobs"><h2>What it does</h2>${uses.map((u) => `<a href="/uses/${u.id}/">${u.name}</a>`).join("")}</nav><nav aria-label="Use it"><h2>Use it</h2><a href="/install/">Install</a><a href="/ai-options/">AI options</a><a href="/support/">Help</a><a href="/changelog/">What is new</a></nav><nav aria-label="Rules"><h2>Rules</h2><a href="/safety/">Safety</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></nav></div>
<p class="small">© <span data-year>2026</span> ${site.publisher || "Tykdo"}. Names of other products belong to their owners.</p></div>`;
}
