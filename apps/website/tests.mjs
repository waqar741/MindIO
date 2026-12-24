// Opens every page of dist/ in a browser. Needs Playwright: node tests.mjs
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { server } from "./serve.mjs";
// Uses the Playwright of the extension if there is none here.
const need = (from) => createRequire(from)("playwright");
let chromium;
try {
  ({ chromium } = need(import.meta.url));
} catch {
  ({ chromium } = need(join(import.meta.dirname, "../chrome-extension/agent/package.json")));
}
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = "http://127.0.0.1:" + server.address().port;
const dist = join(import.meta.dirname, "dist");
const paths = (await readdir(dist, { recursive: true })).filter((f) => f.endsWith("index.html")).map((f) => "/" + f.replaceAll("\\", "/").replace("index.html", ""));
paths.push("/no-such-page");
const browser = await chromium.launch();
const faults = [];
let looked = 0;
for (const width of [320, 360, 390, 412, 768, 1024, 1280, 1366, 1440, 1536, 1920, 2560]) {
  const page = await browser.newPage({ viewport: { width, height: { 1366: 620, 1536: 620 }[width] ?? (width < 700 ? 780 : 900) } });
  page.on("pageerror", (e) => faults.push(`${width} ${page.url()} ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/404/.test(m.text()) && faults.push(`${width} ${page.url()} ${m.text()}`));
  for (const path of paths) {
    await page.goto(base + path);
    if (path === "/" && width > 999) assert((await page.locator(".dock .docked > .btn").boundingBox()).y < page.viewportSize().height - 40, "the main button is below the first view");
    await page.evaluate(() => document.fonts.ready);
    looked++;
    // No text of the drawer front is on the brass tick, which starts at 48% of the picture.
    const covered = await page.evaluate(() => {
      const pic = document.querySelector(".front .backdrop").getBoundingClientRect();
      const wide = 1536 * Math.max(pic.width / 1536, pic.height / 1024);
      const brass = Math.max(pic.left, pic.right - wide * 0.52);
      return [...document.querySelectorAll(".shutter, .small")].filter((e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        return range.getBoundingClientRect().right > brass;
      }).length;
    });
    if (covered) faults.push(`${width} ${path} ${covered} footer texts are on the brass`);
    const found = await page.evaluate(() => {
      const out = [];
      const wide = document.documentElement.clientWidth;
      const lum = (c) => {
        const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const rgb = (s) => (s.match(/[\d.]+/g) ?? []).map(Number);
      const behind = (e) => {
        for (; e; e = e.parentElement) {
          const c = rgb(getComputedStyle(e).backgroundColor);
          if (c.length === 3 || c[3] > 0.95) return c.slice(0, 3);
        }
        return [233, 238, 247];
      };
      if (document.documentElement.scrollWidth > wide) out.push("page is wider than the screen");
      for (const e of document.querySelectorAll("body *")) {
        if (!e.checkVisibility({ visibilityProperty: true }) || e.closest(".vh, a.skip, .hand, svg")) continue;
        const r = e.getBoundingClientRect();
        const name = e.tagName.toLowerCase() + "." + e.className + " " + e.textContent.trim().slice(0, 30);
        // These pictures turn or slide in, and their part cuts them off.
        if (r.width && (r.right > wide + 1 || r.left < -1) && !e.closest(".table, .grid, .next, .dial, .run")) out.push("outside the screen: " + name);
        const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        const css = getComputedStyle(e);
        // The feet of a tab stand outside it.
        if (text && !e.matches(".tab") && e.scrollWidth > e.clientWidth + 2 && css.display !== "inline" && css.overflowX !== "auto") out.push("cut text: " + name);
        if (text) {
          const [a, b] = [lum(rgb(css.color)), lum(behind(e))];
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          const big = parseFloat(css.fontSize) >= 24;
          if (ratio < (big ? 3 : 4.5)) out.push(`contrast ${ratio.toFixed(1)}: ${name}`);
        }
        if (wide < 700 && e.matches("button, summary, .btn, .phone a, .brand") && (r.height < 43.5 || r.width < 43.5)) out.push(`small to tap ${Math.round(r.width)}x${Math.round(r.height)}: ${name}`);
      }
      return [...new Set(out)];
    });
    for (const f of found) faults.push(`${width} ${path} ${f}`);
  }
  await page.close();
}
const short = [...new Set(faults)];
if (short.length) console.log(short.slice(0, 40).join("\n"));
assert.equal(short.length, 0, short.length + " layout faults");
console.log(`PASS ${paths.length} pages at 12 widths: no sideways scroll, cut text, weak contrast or small buttons`);

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(base + "/");
const told = (id, text) => page.locator(`[data-told=${id}]`, { hasText: text }).waitFor();
const go = (id) => page.locator(`[data-part=${id}]`).evaluate((e) => scrollTo(0, scrollY + e.getBoundingClientRect().top - 90));
await told("fill", "4 filled, 1 left");
await page.getByLabel("Your details").fill("Name: Chen Li\nApron size: M");
await page.getByRole("button", { name: "Fill this form" }).click();
await told("fill", "2 filled, 3 left");
assert.equal(await page.locator("[data-field=name] dd").innerText(), "Chen Li");
assert.equal(await page.locator("[data-field=email] dd").innerText(), "Not in your details");
console.log("PASS the example form uses only the given details");
await go("sheet");
await told("sheet", "2 sent, 1 refused");
// The results change the look of the rows, so look at them afterwards.
const strays = (p) => p.evaluate(() => [...document.querySelectorAll("tbody tr")].filter((row) => {
  const r = row.getBoundingClientRect(), t = row.closest("table").getBoundingClientRect();
  return !r.height || r.top < t.top - 1 || r.bottom > t.bottom + 1 || r.left < t.left - 1;
}).map((row) => row.textContent));
assert.deepEqual(await strays(page), [], "a table row is outside its table");
assert.equal(await page.locator(".dock .scene:visible").count(), 1);
await go("seo");
await page.locator("[data-seo] li").nth(5).waitFor();
await page.getByLabel("Title in search results").fill("Short");
await page.getByRole("button", { name: "Check again" }).click();
await page.locator("[data-seo]", { hasText: "5 letters. Say more" }).waitFor();
await go("repeat");
await told("repeat", "Publish waits for you");
await page.getByLabel(/^Campaign name/).fill("");
await page.getByRole("button", { name: "Run the recording" }).click();
await told("repeat", "Paused");
await go("read");
await page.locator("[data-read]", { hasText: "Meera Nair" }).waitFor();
await go("ai");
await page.getByLabel("Online service").check();
await told("ai", "straight to the service you chose");
await go("gate");
await page.getByRole("button", { name: "Publish" }).click();
await told("gate", "I stop and ask you");
const card = page.getByRole("dialog");
assert.match(await card.innerText(), /Press “Publish”\?/);
await page.waitForTimeout(450);
const inside = await card.evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
assert(inside, "the question is partly outside the window");
await page.keyboard.press("Escape");
await told("gate", "I did not press “Publish”");
await page.getByRole("button", { name: "Publish" }).click();
await page.getByRole("button", { name: "Approve once" }).click();
await told("gate", "You approved “Publish” once");
await card.waitFor({ state: "hidden" });
await page.getByRole("button", { name: "Next", exact: true }).click();
await told("gate", "I go on");
await page.getByRole("button", { name: "No AI", exact: true }).click();
await told("ai", "repeated exactly");
assert.equal(await page.locator(".tour .done").count(), 7);
assert.equal(await page.locator(".deal .dealt").count(), 4);
await page.locator(".run").scrollIntoViewIfNeeded();
await page.getByRole("button", { name: "Faster" }).click();
await page.waitForFunction(() => +document.querySelector("[data-through]").textContent >= 2);
await page.getByRole("button", { name: "Stop the belt" }).click();
const rows = () => page.locator(".lane ol").evaluateAll((l) => l.map((o) => Math.round(o.getBoundingClientRect().left)));
const [first, second] = await rows();
assert.equal(first, second, "the two rows of the belt are not in step");
await page.waitForTimeout(300);
assert.deepEqual(await rows(), [first, second], "the belt does not stop");
// The links in the footer: every folder can be pressed on its own tab, and the drawer shuts on the way up.
await page.locator(".front").scrollIntoViewIfNeeded();
await page.evaluate(() => scrollTo(0, 1e6));
await page.waitForTimeout(700);
assert.equal(await page.locator(".folders a").evaluateAll((l) => l.filter((a) => {
  const r = a.getBoundingClientRect();
  return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest("a") !== a;
}).length), 0, "a folder is covered by another");
await page.getByRole("link", { name: "Back to the top" }).click();
await page.waitForFunction(() => scrollY === 0);
await page.waitForFunction(() => !document.querySelector(".shut"));
console.log("PASS the question asks again each time, the list is ticked and the belt runs, counts and stops");
console.log("PASS the panel changes with the section and does each job on the page");
await go("fill");
await go("repeat");
await go("fill");
await page.waitForTimeout(800);
assert.equal(await page.locator(".hand.on").count(), 0);
console.log("PASS quick scrolling leaves no pointer behind");
await page.locator(".drop summary").click();
await page.locator(".jobs a", { hasText: "Repeat jobs" }).hover();
assert(await page.locator(".show .art").nth(3).evaluate((e) => e.classList.contains("on")));
assert.match(await page.locator("[data-line]").innerText(), /\S/);
for (const width of [1000, 1200, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  await page.locator(".drop").evaluate((e) => (e.open = true));
  assert(await page.locator(".drop .sheet").evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= document.querySelector(".page").getBoundingClientRect().right; }), "the menu goes under the panel at " + width);
}
await page.keyboard.press("Escape");
await page.locator(".drop .sheet").waitFor({ state: "hidden" });
// Three quick clicks end where they should.
for (let i = 0; i < 3; i++) await page.locator(".drop summary").click();
await page.waitForTimeout(600);
assert(await page.locator(".drop .sheet").isVisible());
await page.keyboard.press("Escape");
await page.mouse.move(400, 700);
await page.locator(".drop summary").hover();
await page.locator(".drop .sheet").waitFor();
await page.mouse.move(400, 860);
await page.locator(".drop .sheet").waitFor({ state: "hidden" });
console.log("PASS menu closes with Escape");
const res = await page.goto(base + "/no-such-page");
assert.equal(res.status(), 404);
assert(res.headers()["content-security-policy"].includes("default-src 'none'"));
await page.goto(base + "/install/");
const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: /^Download Tykdo/ }).click()]);
assert.match(file.suggestedFilename(), /^tykdo-[\d.]+\.zip$/);
const version = await page.request.get(base + "/version.json");
assert.equal(version.headers()["access-control-allow-origin"], "*");
assert.equal(file.suggestedFilename(), `tykdo-${(await version.json()).version}.zip`);
console.log("PASS 404 page, security headers, download and version file");
const phone = await browser.newPage({ viewport: { width: 390, height: 780 }, reducedMotion: "reduce" });
await phone.goto(base + "/");
assert.equal(await phone.locator("[data-slot] > .scene").count(), 8);
await phone.locator("[data-told=fill]", { hasText: "4 filled" }).waitFor();
await phone.locator(".phone summary").click();
await phone.waitForFunction(() => document.documentElement.classList.contains("locked"));
await phone.locator(".phone .sheet a", { hasText: "Safety" }).click();
await phone.waitForURL(base + "/safety/");
const small = await browser.newPage({ viewport: { width: 390, height: 844 } });
await small.goto(base + "/");
const long = await small.evaluate(() => document.documentElement.scrollHeight);
assert(long < 7600, "the home page is too long on a phone: " + long);
await small.locator("[data-send]").click();
await small.waitForTimeout(600);
const sheet = await small.getByRole("dialog").boundingBox();
assert(Math.abs(sheet.y + sheet.height - 844) < 2 && sheet.width === 390, "the question is a sheet at the bottom of a phone");
const noScript = await browser.newContext({ javaScriptEnabled: false });
const bare = await noScript.newPage();
await bare.goto(base + "/");
assert(await bare.getByRole("heading", { level: 1 }).isVisible());
assert(await bare.getByLabel("Your details").isVisible());
for (const text of ["Online service", "No AI"]) assert(await bare.locator(".doors h3", { hasText: text }).isVisible());
assert(await bare.locator(".doors p", { hasText: "Better at long jobs" }).isVisible());
assert.equal(await bare.locator("[data-stop]").isVisible(), false);
console.log("PASS phone menu, panel below each section, less motion, and text without JavaScript");
await browser.close();
server.close();
