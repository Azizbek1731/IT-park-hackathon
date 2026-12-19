// Renders the app icons from the logo sources in brand/:
//   node scripts/make-icons.mjs
// - public/icons/*  PWA icons (rounded tile, maskable full-bleed, Apple touch icon)
// - src/app/favicon.ico + src/app/icon.svg  browser tab icons (the simplified small mark)
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const mark = await readFile("brand/neuroai-mark.svg", "utf8");
const small = await readFile("brand/neuroai-mark-small.svg", "utf8");

/** Square, edge-to-edge tile (the platform rounds or masks it); the symbol shrunk to fit its safe zone. */
function fullBleed(scale) {
  return mark
    .replace('rx="28"', 'rx="0"')
    .replace('<g id="symbol"', `<g id="symbol" transform="translate(60 60) scale(${scale}) translate(-60 -60)"`);
}

async function png(svg, size, out) {
  await sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile(out);
  console.log("wrote", out);
}

await png(mark, 192, "public/icons/icon-192.png");
await png(mark, 512, "public/icons/icon-512.png");
// Android masks to a circle of 80% diameter: the symbol's corners must stay inside it.
await png(fullBleed(0.85), 512, "public/icons/icon-maskable-512.png");
// iOS rounds the corners itself.
await png(fullBleed(1), 180, "public/icons/apple-touch-icon.png");

// favicon.ico holding 16, 32 and 48 px PNGs (supported by every current browser).
const sizes = [16, 32, 48];
const images = await Promise.all(
  sizes.map((s) => sharp(Buffer.from(small), { density: 600 }).resize(s, s).png().toBuffer()),
);
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(s, e);
  header.writeUInt8(s, e + 1);
  header.writeUInt8(0, e + 2);
  header.writeUInt8(0, e + 3);
  header.writeUInt16LE(1, e + 4);
  header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(images[i].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += images[i].length;
});
await writeFile("src/app/favicon.ico", Buffer.concat([header, ...images]));
console.log("wrote src/app/favicon.ico");

await writeFile("src/app/icon.svg", small.replace(' width="512" height="512"', ""));
console.log("wrote src/app/icon.svg");
