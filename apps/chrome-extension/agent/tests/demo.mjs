import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("demo.html", import.meta.url));
createServer((req, res) => {
  if (req.method !== "GET" || req.url !== "/") {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(page);
}).listen(4173, "127.0.0.1", () =>
  console.log(
    "Open http://127.0.0.1:4173/ for the local Mind IO exercise. Press Ctrl+C to stop.",
  ),
);
