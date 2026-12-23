// Checks dist/ after a build: links, titles, headings, data and wording.
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, relative } from "node:path";
const dist = join(import.meta.dirname, "dist");
const files = (await readdir(dist, { recursive: true })).filter((f) => f.endsWith(".html"));
const faults = [];
const pages = new Map();
for (const f of files) pages.set("/" + relative(dist, join(dist, f)).replaceAll("\\", "/").replace(/index\.html$/, ""), await readFile(join(dist, f), "utf8"));
const seen = { title: new Map(), description: new Map() };
for (const [path, html] of pages) {
  const bad = (m) => faults.push(path + "  " + m);
  const listed = !/^\/(404|500)/.test(path);
  const title = html.match(/<title>(.*?)<\/title>/)?.[1] ?? "";
  const description = html.match(/name="description" content="(.*?)"/)?.[1] ?? "";
  if (listed) {
    if (title.length < 45 || title.length > 62) bad(`title has ${title.length} letters`);
    if (description.length < 135 || description.length > 162) bad(`description has ${description.length} letters`);
    for (const [k, v] of Object.entries({ title, description })) {
      if (seen[k].has(v)) bad(`same ${k} as ${seen[k].get(v)}`);
      seen[k].set(v, path);
    }
  }
  if ((html.match(/<h1/g) ?? []).length !== 1) bad("needs exactly one h1");
  if (/ style="| on[a-z]+="/.test(html)) bad("inline style or handler is blocked by the security rules");
  if (/[—–]/.test(html)) bad("has a dash we do not use");
  if (/undefined|\[object|lorem/i.test(html)) bad("has leftover text");
  if (/<img(?![^>]*\balt=)/.test(html)) bad("picture without alt");
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  if (new Set(ids).size !== ids.length) bad("same id twice");
  for (const [, data] of html.matchAll(/ld\+json">(.*?)<\/script>/gs)) JSON.parse(data);
  for (const [, raw] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:)/.test(raw)) continue;
    const [to, hash] = raw.split("#");
    const target = to || path;
    if (!pages.has(target) && !existsSync(join(dist, target))) bad("broken link " + raw);
    else if (hash && !pages.get(target)?.includes(`id="${hash}"`)) bad("no such place " + raw);
  }
}
for (const f of ["robots.txt", "sitemap.xml", "llms.txt", "site.webmanifest", "favicon.ico", "share.png"]) if (!existsSync(join(dist, f))) faults.push(f + " is missing");
if (process.env.LIVE === "1") for (const [path, html] of pages) if (/class="(frame|fillin)/.test(html)) faults.push(path + "  still has a gap to fill");
if (faults.length) {
  console.error(faults.join("\n"));
  process.exit(1);
}
console.log(pages.size + " pages checked, no faults");
