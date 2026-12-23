// Writes brand/image-prompts.csv from the list in src/art.mjs.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { list } from "./src/art.mjs";
const cell = (v) => `"${String(v).replaceAll('"', '""')}"`;
const sorted = [...list].sort((a, b) => !!b.first - !!a.first);
const rows = [
  ["No", "Make first", "File name", "Where it is used", "Shape", "Size", "Background", "Prompt for ChatGPT", "Text for screen readers"],
  ...sorted.map((a, i) => [
    i + 1,
    a.first ? "Yes" : "Later",
    a.id + ".png",
    a.where,
    a.ratio === "1:1" ? "Square" : "Landscape 3:2",
    a.make,
    a.background,
    a.prompt,
    a.alt ?? "",
  ]),
];
// The mark at the start makes Excel read the file as UTF-8.
writeFileSync(
  join(import.meta.dirname, "../../brand/image-prompts.csv"),
  "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n",
);
console.log(rows.length - 1 + " prompts");
