// Renders the PNG icons from the SVG files. Run from this folder: node render.cjs
const { chromium } = require("playwright");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const at = (f) => join(__dirname, f);
const agent = at("../apps/chrome-extension/agent/public/");
const pilot = at("../apps/chrome-extension/");
const site = at("../apps/website/public/");
const jobs = [
  ["icon-small.svg", 16, agent + "icon16.png"],
  ["icon-small.svg", 32, agent + "icon32.png"],
  ["icon.svg", 48, agent + "icon48.png"],
  ["icon.svg", 128, agent + "icon128.png", 96],
  ["icon-square.svg", 180, site + "apple-touch-icon.png"],
  ["icon.svg", 192, site + "icon-192.png"],
  ["icon.svg", 512, site + "icon-512.png"],
  ["icon-square.svg", 512, site + "icon-maskable-512.png"],
  ["icon-small.svg", 32, site + "favicon-32.png"],
  ["icon.svg", 1024, at("icons/tykdo-1024.png")],
];
(async () => {
  const browser = await chromium.launch();
  for (const [svg, size, path, inner = size] of jobs) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<style>body{margin:0;display:grid;place-items:center;height:100vh}svg{width:${inner}px;height:${inner}px}</style>${readFileSync(at(svg), "utf8")}`,
    );
    await page.screenshot({ path, omitBackground: true });
    await page.close();
  }
  await browser.close();
})();
