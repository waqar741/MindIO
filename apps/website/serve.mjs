// Shows dist/ at http://localhost:4180 with the same headers as the live site.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, posix } from "node:path";
const here = import.meta.dirname;
const { headers } = JSON.parse(await readFile(join(here, "vercel.json"), "utf8"));
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".zip": "application/zip", ".webmanifest": "application/manifest+json" };
export const server = createServer(async (req, res) => {
  // Always forward slashes, on Windows too.
  const path = posix.normalize(decodeURIComponent(new URL(req.url, "http://x").pathname).replaceAll("\\", "/"));
  const rules = headers.filter((h) => new RegExp("^" + h.source + "$").test(path)).flatMap((h) => h.headers);
  for (const h of rules) if (h.key !== "Strict-Transport-Security") res.setHeader(h.key, h.value);
  const file = join(here, "dist", path.endsWith("/") ? path + "index.html" : path);
  try {
    const body = await readFile(file);
    res.setHeader("content-type", types[extname(file)] ?? "application/octet-stream");
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.setHeader("content-type", types[".html"]);
    res.end(await readFile(join(here, "dist/404.html")));
  }
});
if (process.argv[1] === import.meta.filename) {
  const port = process.env.PORT || 4180;
  server.listen(port, "127.0.0.1", () => console.log("http://localhost:" + port));
}
