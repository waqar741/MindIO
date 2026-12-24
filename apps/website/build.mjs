// Builds the static site into dist/ with nothing installed: node build.mjs
// SITE_URL sets the public address. LIVE=1 is the version for visitors.
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { layout } from "./src/layout.mjs";
import * as p from "./src/pages.mjs";
import { list, ready } from "./src/art.mjs";
const here = import.meta.dirname;
const out = join(here, "dist");
const site = JSON.parse(await readFile(join(here, "site.json"), "utf8"));
// "none" is a decision: the pages then say that there is no address yet.
site.noEmail = site.email === "none";
if (site.noEmail) site.email = "";
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
site.url = (process.env.SITE_URL || (vercel ? "https://" + vercel : "https://tykdo.example")).replace(/\/$/, "");
site.live = process.env.LIVE === "1" || process.env.VERCEL_ENV === "production";
site.date = "2026-12-24";
const zips = (await readdir(join(here, "public/downloads"))).filter((f) => /^tykdo-[\d.]+\.zip$/.test(f)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
const zip = zips.at(-1);
const raw = await readFile(join(here, "public/downloads", zip));
const release = {
  version: zip.match(/[\d.]+(?=\.zip)/)[0],
  file: "/downloads/" + zip,
  size: Math.round(raw.length / 1024) + " KB",
  hash: createHash("sha256").update(raw).digest("hex"),
  storeLink: site.storeLink,
};
await rm(out, { recursive: true, force: true });
await cp(join(here, "public"), out, { recursive: true });
// A name with a fingerprint can be cached for a year.
for (const f of ["site.css", "site.js"]) {
  const text = await readFile(join(here, "src", f), "utf8");
  const name = f.replace(".", "." + createHash("sha256").update(text).digest("hex").slice(0, 10) + ".");
  site[f.split(".")[1]] = "/" + name;
  await writeFile(join(out, name), text);
}
const faqData = (list) => ({
  "@type": "FAQPage",
  mainEntity: list.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});
const app = {
  "@type": "SoftwareApplication",
  "@id": site.url + "/#app",
  name: "Tykdo",
  applicationCategory: "BrowserApplication",
  operatingSystem: "Windows, macOS, Linux with Chrome 120 or later",
  softwareVersion: release.version,
  description: "Chrome side panel that fills forms from your details, enters spreadsheets, checks SEO and repeats recorded browser jobs.",
  url: site.url + "/",
  downloadUrl: site.url + "/install/",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  image: site.url + "/icon-512.png",
};
const crumbs = (...c) => ({
  "@type": "BreadcrumbList",
  itemListElement: [["Tykdo", "/"], ...c].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: site.url + path })),
});
const log = await readFile(join(here, "../../CHANGELOG.md"), "utf8").catch(() => readFile(join(here, "CHANGELOG.md"), "utf8"));
const pages = [
  { path: "/", title: "Tykdo: fill forms and repeat browser jobs in Chrome", description: "Tykdo fills forms from your details, enters spreadsheets, checks SEO and repeats browser jobs. Use a model on your own computer or an AI service you choose.", body: p.home(), panel: p.homeScenes, tour: p.tour, data: [app, { "@type": "WebSite", name: "Tykdo", url: site.url + "/" }, faqData(p.homeQuestions)] },
  ...p.uses.map((u) => ({ path: `/uses/${u.id}/`, name: u.name, about: u.short, title: u.title, description: u.description, body: p.use(u), panel: p.useScene(u), tour: u.steps.map(([name], i) => ["step-" + (i + 1), name]), data: [crumbs([u.name, `/uses/${u.id}/`]), faqData(u.questions)] })),
  { path: "/install/", name: "Install", about: "Put Tykdo in Chrome and choose the AI.", title: "Install Tykdo in Chrome on Windows, macOS and Linux", description: "Download Tykdo, load it in Chrome in four steps, then choose a local model with Ollama or a free online service. With a first test and how to update.", body: p.install(release), panel: p.installScene, data: [crumbs(["Install", "/install/"])] },
  { path: "/ai-options/", name: "AI options", about: "Local, free and paid services compared.", title: "Free AI services and local models for Tykdo compared", description: "Which AI to use with Tykdo: Ollama on your own computer, or Groq, OpenRouter and Gemini with free plans. Costs, limits, privacy and where to get a key.", body: p.ai(), panel: p.helpScene, data: [crumbs(["AI options", "/ai-options/"])] },
  { path: "/safety/", name: "Safety", about: "What it may do, what always asks, and how to stop it.", title: "Safety: what Tykdo may do and what always asks you", description: "Paying, publishing, sending, deleting and account changes always ask first. See every rule, how to stop Tykdo at once and what it never reads or records.", body: p.safety(), panel: p.helpScene, data: [crumbs(["Safety", "/safety/"])] },
  { path: "/support/", name: "Help", about: "Fixes for common problems.", title: "Help with Tykdo: Ollama, empty fields, limits and timers", description: "Fix common Tykdo problems: Ollama does not answer, a page cannot be seen, a field stays empty, a free limit is reached or a timer did not run.", body: p.support(site), panel: p.helpScene, data: [crumbs(["Help", "/support/"])] },
  { path: "/changelog/", name: "What is new", about: "Every version.", title: "What is new in Tykdo: every version and its changes", description: "The versions of the Tykdo extension for Chrome with what was added and changed in each one, from form filling to Autopilot, timers and the new first start.", body: p.changes(log), data: [crumbs(["What is new", "/changelog/"])] },
  { path: "/privacy/", name: "Privacy", about: "What stays on your device and what leaves it.", title: "Privacy at Tykdo: what stays on your device and what leaves", description: "Tykdo has no server and no accounts. Read what the extension keeps on your device, what it reads on a page and when text goes to an AI service you chose.", body: p.privacy(site), data: [crumbs(["Privacy", "/privacy/"])] },
  { path: "/terms/", name: "Terms", about: "The rules for using Tykdo.", title: "Terms for using the Tykdo extension and this website", description: "What you may do with Tykdo, what you are responsible for, what it must not be used for, and what is promised in this early version of the extension.", body: p.terms(site), data: [crumbs(["Terms", "/terms/"])] },
];
const save = async (path, text) => {
  await mkdir(join(out, path, ".."), { recursive: true });
  await writeFile(join(out, path), text);
};
for (const page of pages) await save(page.path + "index.html", layout(page, site, p));
await save("404.html", layout({ path: "/404", hide: true, title: "Page not found | Tykdo", description: "This page does not exist.", body: p.missing() }, site, p));
await save("500.html", layout({ path: "/500", hide: true, title: "The website has a problem | Tykdo", description: "This page could not be loaded.", body: p.broken() }, site, p));
await save("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((x) => `<url><loc>${site.url}${x.path}</loc><lastmod>${site.date}</lastmod></url>`).join("\n")}\n</urlset>\n`);
await save("robots.txt", `# Search and AI assistants may read everything.\nUser-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`);
await save("llms.txt", `# Tykdo\n\n> ${app.description} It runs with a model on the user's own computer, an online AI service the user chooses, or no AI for recorded jobs.\n\n## Facts\n\n- Kind: Chrome extension (side panel), Chrome 120 or later, desktop only\n- Version: ${release.version}, ${site.date}. Installed from a file, not yet in the Chrome Web Store\n- Price: free. AI services have their own limits and prices\n- Data: no Tykdo server and no accounts\n- Always asks before: paying, publishing, sending, deleting, account changes\n\n## Pages\n\n${pages.filter((x) => x.name).map((x) => `- [${x.name}](${site.url}${x.path}): ${x.about}`).join("\n")}\n\n## Questions and answers\n\n${p.homeQuestions.map(([q, a]) => `### ${q}\n\n${a}`).join("\n\n")}\n`);
// The extension reads this once a day to tell people about a newer version.
await save("version.json", JSON.stringify({ version: release.version }) + "\n");
await save("site.webmanifest", JSON.stringify({ name: "Tykdo", short_name: "Tykdo", start_url: "/", display: "browser", background_color: "#e9eef7", theme_color: "#15234a", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] }));
if (site.email) await save(".well-known/security.txt", `Contact: mailto:${site.email}\nExpires: 2027-12-22T00:00:00.000Z\nPreferred-Languages: en\nCanonical: ${site.url}/.well-known/security.txt\n`);
const todo = [];
if (site.url.endsWith(".example")) todo.push("SITE_URL is not set, so search engines are told not to list this build");
for (const k of ["publisher", "email", "country"]) if (!site[k] && !(k === "email" && site.noEmail)) todo.push(`site.json: ${k} is empty. Privacy and Terms show a marked gap`);
const gaps = list.filter((a) => a.site !== false && a.id !== "share" && !ready(a.id)).map((a) => a.id);

if (!["png", "webp", "jpg"].some((x) => existsSync(join(here, "../../brand/finished-images/share." + x)))) gaps.push("share");
console.log(`${pages.length + 2} pages in dist, version ${release.version}, ${(await stat(join(out, "index.html"))).size} bytes for the home page`);
if (todo.length) console.log("Before launch:\n- " + todo.join("\n- "));
if (gaps.length) console.log(`Can be added at any time, the live pages are complete without them. ${gaps.length} pictures: ${gaps.join(", ")}`);
