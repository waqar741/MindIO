// Takes the PNG files from brand/finished-images, checks, cuts and shrinks
// them, and puts them where the site and the store text expect them.
import sharp from "sharp";
import { mkdir, readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { list } from "./src/art.mjs";
const here = import.meta.dirname;
const from = join(here, "../../brand/finished-images");
const art = join(here, "public/art");
const store = join(here, "../../brand/store");
await mkdir(art, { recursive: true });
const files = (await readdir(from)).filter((f) => /\.(png|webp|jpe?g)$/i.test(f));
for (const f of files) {
  const id = f.replace(/\.[^.]+$/, "").toLowerCase();
  const a = list.find((x) => x.id === id);
  if (!a) {
    console.log(`? ${f}: no picture with this name in the list`);
    continue;
  }
  const image = sharp(join(from, f));
  const { width, height } = await image.metadata();
  const cut = a.background === "Transparent";
  const notes = [];
  if (width < a.save) notes.push(`only ${width} px wide, ${a.save} is needed`);
  if (cut) {
    const corner = await sharp(join(from, f)).ensureAlpha().extract({ left: 2, top: 2, width: 8, height: 8 }).raw().toBuffer();
    if (corner[3] > 20) notes.push("the background is not transparent, ask ChatGPT again");
  }
  let out;
  if (id === "share") {
    // The logo goes on the quiet left side.
    out = join(here, "public/share.png");
    const logo = await sharp(await readFile(join(here, "../../brand/logo-on-dark.svg")), { density: 300 }).resize({ width: 430 }).toBuffer();
    const base = await image.resize(1200, 630, { fit: "cover" }).toBuffer();
    await sharp(base).composite([{ input: logo, left: 70, top: 245 }]).png({ palette: true, quality: 90 }).toFile(out);
  } else if (a.site === false && a.crop) {
    await mkdir(store, { recursive: true });
    out = join(store, id + ".png");
    await image.resize(...a.crop, { fit: "cover" }).flatten({ background: "#15234a" }).png().toFile(out);
  } else if (a.site === false) {
    await mkdir(store, { recursive: true });
    out = join(store, id + ".webp");
    await image.resize({ width: 512, height: 512, fit: "contain", background: "#0000" }).webp({ quality: 88 }).toFile(out);
  } else {
    out = join(art, id + ".webp");
    const size = cut ? { width: a.save, height: a.save, fit: "contain", background: "#0000" } : { width: a.save, withoutEnlargement: true };
    await image.resize(size).webp({ quality: cut ? 86 : 74 }).toFile(out);
  }
  console.log(`${notes.length ? "!" : "+"} ${id}: ${width} x ${height}, saved ${Math.round((await stat(out)).size / 1024)} KB${notes.length ? ". " + notes.join(". ") : ""}`);
}
console.log(files.length ? "Now run: npm run build" : "No pictures in brand/finished-images yet");
