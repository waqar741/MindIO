import { backdrop, bare } from "./art.mjs";
import { mark, tick } from "./pages.mjs";
export function layout(page, site, { uses }) {
  const url = site.url + page.path;
  const hidden = page.hide || site.url.endsWith(".example");
  const here = (path) => (page.path === path ? ' aria-current="page"' : "");
  const brand = `<a class="brand tab" href="/"${here("/")}>${mark}<span>Tykdo</span></a>`;
  const inJobs = page.path.startsWith("/uses/");
  const jobs = `<div class="show" aria-hidden="true">${uses.map((u) => bare(u.id, u === (uses.find((x) => page.path.includes(x.id)) ?? uses[0]) ? "on" : "")).join("")}<p class="line"><span data-line>${(uses.find((x) => page.path.includes(x.id)) ?? uses[0]).say}</span></p></div><div class="jobs"><i class="glide" aria-hidden="true"></i>${uses.map((u) => `<a href="/uses/${u.id}/"${here(`/uses/${u.id}/`)} data-say="${u.say}"><b>${u.name}</b><span>${u.short}</span></a>`).join("")}</div>`;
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
<body id="top">
<a class="skip" href="#main">Skip to the text</a>
<div class="stage${page.panel ? "" : " alone"}"><div class="page">
<header class="top">${brand}
<nav class="wide" aria-label="Main"><i class="glide" aria-hidden="true"></i><details class="drop" data-menu><summary class="tab${inJobs ? " here" : ""}">What it does</summary><div class="sheet">${jobs}</div></details>${links}</nav>
<a class="btn get" href="/install/"${here("/install/")}>Get Tykdo</a>
<details class="phone" data-menu data-lock><summary aria-label="Menu"><i></i><i></i></summary><nav class="sheet" aria-label="Menu">${uses.map((u) => `<a href="/uses/${u.id}/"${here(`/uses/${u.id}/`)}>${bare(u.id)}${u.name}</a>`).join("")}<div class="rest">${links.replaceAll(' class="tab"', "")}</div></nav></details>
</header>
<main id="main" tabindex="-1">${page.body}</main></div>
${page.panel ? `<aside class="dock" aria-label="Example of the Tykdo panel"><div class="docked"><div class="dockbar">${mark}<b>Tykdo</b></div>${page.tour ? `<nav class="tour" aria-label="On this page">${page.tour.map(([id, name]) => `<a href="#${id}">${tick()}<span>${name}</span></a>`).join("")}</nav>` : ""}<div class="scenes" data-scenes>${page.panel}</div><a class="btn" href="/install/">Get Tykdo</a></div></aside>` : ""}</div>
<footer class="foot">${footer(uses, site, here)}</footer>
${page.path === "/" ? popup : ""}
</body>
</html>
`;
}
/** The question the extension asks before a risky button. */
const popup = `<dialog class="ask-card" data-ask aria-labelledby="ask-title"><form method="dialog"><p class="who">${mark}Tykdo asks</p><h2 id="ask-title"></h2><p data-why></p><div class="answers"><button value="no">Leave it</button><button value="yes" class="yes">Approve once</button></div></form><div class="approved" aria-live="polite">${tick()}<p data-done></p></div></dialog>`;

/** Forms people really fill in again and again. The last word says how each one ends. */
const forms = ["Leave request", "Supplier sign-up", "School trip", "Expense claim", "Job application", "Course booking", "Club renewal", "Address change", "Guest list", "Product listing", "Warranty card", "Room booking"];
const lane = (cls) => `<div class="lane ${cls}"><ol>${forms.map((f, i) => `<li class="${i % 5 === 3 ? "yours" : ""}"><b>${f}</b><i></i><i></i><i></i>${tick()}</li>`).join("")}</ol></div>`;
function footer(uses, site, here) {
  const file = (name, links) => `<nav class="folders" aria-label="${name}"><h2>${name}</h2>${links.map(([to, text]) => `<a href="${to}"${here(to)}><span class="leaf"><b>${text}</b></span></a>`).join("")}</nav>`;
  return `<div class="close"><h2>Boring forms go in. Done ones come out.</h2><a class="btn big" href="/install/">Get Tykdo</a></div>
<div class="belt" data-belt><div class="run" aria-hidden="true">${lane("empty")}${lane("full")}${bare("gate", "arch")}</div>
<p class="meter"><span><b data-through>0</b> <span data-word>forms</span> through the gate while you watched</span><button type="button" data-faster hidden>Faster</button><button type="button" data-stop hidden>Stop the belt</button></p></div>
<div class="floor" data-drawer>${file("What it does", uses.map((u) => [`/uses/${u.id}/`, u.name]))}${file("Use it", [["/install/", "Install"], ["/ai-options/", "AI options"], ["/support/", "Help"], ["/changelog/", "What is new"]])}${file("Rules", [["/safety/", "Safety"], ["/privacy/", "Privacy"], ["/terms/", "Terms"]])}
<div class="front">${backdrop("footer")}<div class="plate">${mark}<b>© <span data-year>2026</span> ${site.publisher || "Tykdo"}</b></div><p class="small">Names of other products belong to their owners.</p><a class="shutter" href="#top" data-shut>Back to the top</a></div></div>`;
}
