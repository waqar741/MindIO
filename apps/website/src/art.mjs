// Every picture of the site and the store, in one list. The site shows the
// finished file if it exists, and csv.mjs turns the same list into the prompts
// for ChatGPT. No picture is drawn by code.
import { existsSync } from "node:fs";
import { join } from "node:path";
const art = join(import.meta.dirname, "../public/art");

const look =
  "Materials: solid polished brass round rod, about 8 mm thick, bent by hand with soft rounded corners and round ends, with fine brushing marks and tiny tool marks; and thick cotton paper with visible fibre and crisp folded edges, in deep steel blue (#15234a) and pale frost white (#e9eef7).";
const light =
  "One large soft light from the upper left, warm reflections on the brass, short soft contact shadow, true weight, sharp focus, 50 mm lens. Quiet, precise and expensive, like a watchmaker's catalogue.";
const cutout =
  "Seen slightly from above. The whole object is inside the frame with 8% free space on every side. Fully transparent background, no floor, no scenery.";
const avoid =
  "No text, letters, numbers or logos. No plastic, clay, glass, neon, glow or gradients. No robots, hands, people, computers or screens. No extra objects.";

const sticker = (o) => ({
  ratio: "1:1",
  make: "1024 x 1024",
  save: 720,
  background: "Transparent",
  ...o,
  prompt: `Create one square image, 1024 x 1024, PNG with a transparent background: a studio photograph of one handmade object. ${look} The object: ${o.subject} ${cutout} ${light} ${avoid}`,
});
const scene = (o) => ({
  ratio: "3:2",
  make: "1536 x 1024",
  save: 1536,
  background: "Full picture",
  alt: "",
  ...o,
  prompt: `Create one landscape image, 1536 x 1024: a studio photograph of handmade things. ${look} The scene: ${o.subject} ${light} ${avoid}`,
});

export const list = [
  scene({
    id: "hero",
    first: true,
    where: "Home, wide picture above Where the thinking happens",
    alt: "Three brass rods on dark blue paper, the lowest one bent into a tick",
    subject:
      "a wall of deep steel blue paper, almost dark, filling the whole picture. Along the right edge and the upper right corner, three long brass rods run in from the right, one above the other, and the lowest one bends down and up again into a large tick. The left 60% stays empty, dark and calm, so white text can stand on it. No bright spot on the left.",
  }),
  sticker({
    id: "fill-forms",
    first: true,
    where: "The page Fill forms",
    alt: "A paper form with brass lines, the last one bent into a tick",
    subject:
      "an upright sheet of frost white paper, slightly curved, standing like an open card. Three short brass rods lie across it as the lines of a form. The lowest rod continues past the paper edge and bends into a bold tick.",
  }),
  sticker({
    id: "spreadsheet",
    first: true,
    where: "Home and the page Spreadsheet to form",
    alt: "A stack of paper strips held by a brass rod with a tick",
    subject:
      "a neat stack of twelve narrow paper strips, alternating frost white and steel blue, fanned out a little like rows of a table. One brass rod passes through a hole at the left end of all strips and holds them together, and its upper end bends into a tick.",
  }),
  sticker({
    id: "seo",
    first: true,
    where: "Home and the page SEO check",
    alt: "A brass magnifying ring over folded paper pages",
    subject:
      "a magnifying ring made of one bent brass rod, an open circle without glass whose handle is the same rod. It leans over three small folded frost white paper pages standing one behind the other, and one page corner inside the ring is folded up and shows steel blue.",
  }),
  sticker({
    id: "repeat",
    first: true,
    where: "Home and the page Repeat jobs",
    alt: "A brass rod bent into a loop around a paper dial",
    subject:
      "a round dial of thick steel blue paper with twelve small notches cut in its edge and no numbers. One brass rod runs around it as an almost closed circle and its end bends inwards into a tick, like the hand of a clock.",
  }),
  sticker({
    id: "read-write",
    where: "Home and the page Read and write",
    alt: "A brass pen drawing a line on a folded paper letter",
    subject:
      "a frost white paper letter folded in three, standing half open. A brass rod, tapered to a point at one end like a pen, rests across it and has left one raised brass line on the paper.",
  }),
  sticker({
    id: "local",
    first: true,
    where: "Home, On your computer",
    alt: "A closed paper box held shut by one brass rod",
    subject:
      "a small closed box folded from thick steel blue paper, the size of a hand. One brass rod is wrapped once around it like a ribbon and hooks into itself at the front, so the box is clearly shut.",
  }),
  sticker({
    id: "online",
    where: "Home, With an online service",
    alt: "A paper envelope with a brass rod arching out of it",
    subject:
      "an open frost white paper envelope lined with steel blue. A brass rod rises out of it in one high arch and ends in a small round loop, like a line sent away and coming back.",
  }),
  sticker({
    id: "recorded",
    where: "Home, With no AI",
    alt: "Folded paper threaded on one straight brass rod",
    subject:
      "a long narrow strip of frost white paper folded in a zigzag of eight even folds, standing on edge. A brass rod is threaded through the middle of all folds, straight and exact, with round ends.",
  }),
  sticker({
    id: "gate",
    first: true,
    where: "Home, Some buttons stay yours",
    alt: "A closed brass gate with a red tag, in front of blue paper",
    subject:
      "a small garden gate made only of bent brass rod, four upright bars in a rounded frame, standing closed. Behind it waits one steel blue paper card. A small round tag of vermilion red (#cf3f22) paper hangs from the latch. This red tag is the only red thing.",
  }),
  scene({
    id: "safety",
    where: "Safety page, wide picture",
    alt: "A small closed brass gate on dark blue paper",
    subject:
      "a table covered with deep steel blue paper, seen from a low angle, almost dark. At the far right, in the last quarter of the picture, a closed small gate of bent brass rod throws a long soft shadow to the right. The left three quarters stay empty, dark and calm for white text.",
  }),
  sticker({
    id: "install",
    where: "Install page",
    alt: "A blue paper tile with a brass handle set into a paper frame",
    subject:
      "a square tile of steel blue paper with rounded corners, half pushed into a slot in a thick frost white paper block. A bent brass rod forms a pull handle on the tile.",
  }),
  sticker({
    id: "support",
    where: "Support page",
    alt: "A desk bell made from brass rod on a blue paper disc",
    subject:
      "a small table bell whose outline is drawn only with bent brass rod, open like a wire drawing, standing on a round steel blue paper base, with a small folded frost white note leaning on it.",
  }),
  sticker({
    id: "lost",
    where: "Page not found",
    alt: "A brass line that ends in a loose tangle",
    subject:
      "one brass rod that starts as a straight line and then runs into a loose, friendly tangle of three loops without a clear end, lying on a small torn piece of frost white paper.",
  }),
  scene({
    id: "footer",
    first: true,
    where: "Footer of every page",
    subject:
      "a wall of very dark steel blue paper (#0d1733) filling the picture. In the right half, one single thick brass rod comes in from the top, runs down and bends into a very large tick with round ends. It throws a soft shadow on the paper. The left half stays empty and dark for text.",
  }),
  scene({
    id: "share",
    first: true,
    where: "Preview when a link is shared. The name is added by the site build",
    save: 1200,
    crop: [1200, 630],
    subject:
      "a wall of deep steel blue paper. In the right half stands an upright frost white paper sheet with three brass rods across it as form lines, the lowest one bent into a large tick that leaves the sheet. The left half stays empty and dark. Keep the important parts away from the top and bottom edge.",
  }),
  scene({
    id: "store-tile",
    site: false,
    where: "Chrome Web Store, small tile, cut to 440 x 280",
    save: 440,
    crop: [440, 280],
    subject:
      "seen straight from the front, three thick brass rods on deep steel blue paper: two short lines above each other and a third line that bends into a bold tick. Centred and large, very simple, readable at the size of a stamp.",
  }),
  scene({
    id: "store-wide",
    site: false,
    where: "Chrome Web Store, wide tile, cut to 1400 x 560",
    save: 1400,
    crop: [1400, 560],
    subject:
      "a very wide calm arrangement on deep steel blue paper: at the right a frost white paper form with brass lines and a large brass tick, behind it a stack of paper strips and a small brass gate. The left half stays empty for the name. Keep everything in the middle 60% of the height.",
  }),
  scene({
    id: "store-screens",
    site: false,
    where: "Chrome Web Store, background behind the five screenshots, 1280 x 800",
    save: 1280,
    crop: [1280, 800],
    subject:
      "deep steel blue paper with very fine fibre, evenly lit and almost plain. One thin brass rod runs along the lower edge and turns up at the right corner. The middle stays completely empty.",
  }),
  sticker({
    id: "sticker-tick",
    site: false,
    first: true,
    where: "Sticker for posts and messages",
    subject:
      "one single bold tick made of thick brass rod with round ends, standing upright on its corner, nothing else.",
  }),
  sticker({
    id: "sticker-lines",
    site: false,
    where: "Sticker for posts and messages",
    subject:
      "three brass rods lying one above the other: a long one, a shorter one, and a third that bends into a tick. Seen from the front, flat, with a soft shadow.",
  }),
  sticker({
    id: "sticker-done-stack",
    site: false,
    where: "Sticker for posts and messages",
    subject:
      "a tidy pile of folded frost white paper forms tied with one loop of brass rod, with a small tick at the end of the rod.",
  }),
];
export const find = (id) => list.find((a) => a.id === id);
export const ready = (id) => existsSync(join(art, id + ".webp"));

// Frames show where a picture is still missing. The live build leaves them out.
const live = process.env.LIVE === "1" || process.env.VERCEL_ENV === "production";
export function picture(id, cls = "", lazy = true) {
  const a = find(id);
  if (!a) throw Error("No picture called " + id);
  if (ready(id))
    return `<img class="art ${cls}" src="/art/${id}.webp" alt="${a.alt}" width="${a.save}" height="${a.save}"${lazy ? ' loading="lazy"' : ""} decoding="async">`;
  return live
    ? ""
    : `<p class="frame ${cls}"><b>${id}.png</b><span>Picture from ChatGPT goes here</span></p>`;
}
/** The same picture where the words beside it already say everything. */
export const bare = (id, cls = "") =>
  ready(id) ? `<img class="art ${cls}" src="/art/${id}.webp" alt="" width="${find(id).save}" height="${find(id).save}" loading="lazy" decoding="async">` : "";
/** A photo behind a section. Without the file the plain colour stays. */
export const backdrop = (id, first) =>
  ready(id)
    ? `<img class="backdrop" src="/art/${id}.webp" alt="" width="1536" height="1024"${first ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`
    : "";
/** A wide picture of its own, with nothing written across it. */
export const band = (id) =>
  ready(id)
    ? `<img class="wideart" src="/art/${id}.webp" alt="${find(id).alt}" width="1536" height="1024" loading="lazy" decoding="async">`
    : live
      ? ""
      : `<p class="frame wideart"><b>${id}.png</b><span>Wide picture from ChatGPT goes here</span></p>`;
