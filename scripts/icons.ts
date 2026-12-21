/**
 * Renders the extension icons and Chrome Web Store artwork from SVG.
 * Run with `bun run icons`; outputs are committed, so this only needs re-running after design changes.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

const GRADIENT = "";

// History arrow with a cross: "rewind" + "remove". Same artwork as the popup logo.
const GLYPH = `
  <g fill="none" stroke="#f4f1ea" stroke-linecap="round" stroke-linejoin="round">
    <path d="M33 64a31 31 0 1 1 9.1 21.9" stroke-width="10"/>
    <path d="M55 55l18 18M73 55 55 73" stroke-width="9"/>
  </g>
  <path d="M21 52h24L33 70z" fill="#f4f1ea" stroke="#f4f1ea" stroke-width="4" stroke-linejoin="round"/>`;

const tile = (x = 0, y = 0, scale = 1) =>
  `<g transform="translate(${x} ${y}) scale(${scale})"><rect width="128" height="128" rx="28" fill="#2f6f4e"/>${GLYPH}</g>`;

/** Small sizes fill the canvas; 128px follows the store guideline of 96px artwork + 16px padding. */
function iconSvg(padded: boolean) {
  const inner = padded ? tile(16, 16, 0.75) : tile();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs>${GRADIENT}</defs>${inner}</svg>`;
}

function promoSvg(width: number, height: number) {
  const s = height / 280;
  const font = `font-family="Segoe UI, Helvetica Neue, Arial, sans-serif"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#f4f1ea"/>
  ${tile(40 * s, (height - 96 * s) / 2, (96 * s) / 128)}
  <text x="${160 * s}" y="${height / 2 - 6 * s}" ${font} font-size="${32 * s}" font-weight="600" fill="#1d1c1a">History Cleaner</text>
  <text x="${161 * s}" y="${height / 2 + 24 * s}" ${font} font-size="${14 * s}" fill="#69655d">Delete history by keyword or website.</text>
  <text x="${161 * s}" y="${height / 2 + 45 * s}" ${font} font-size="${14 * s}" fill="#69655d">Keep chosen sites out of it for good.</text>
</svg>`;
}

function render(svg: string, width: number): Buffer {
  return new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    font: { loadSystemFonts: true, defaultFontFamily: "Arial" },
  })
    .render()
    .asPng();
}

mkdirSync("public/icons", { recursive: true });
mkdirSync("store", { recursive: true });

for (const size of [16, 32, 48]) writeFileSync(`public/icons/icon-${size}.png`, render(iconSvg(false), size));
writeFileSync("public/icons/icon-128.png", render(iconSvg(true), 128));
writeFileSync("store/store-icon-128.png", render(iconSvg(true), 128));
writeFileSync("store/promo-small-440x280.png", render(promoSvg(440, 280), 440));
writeFileSync("store/promo-marquee-1400x560.png", render(promoSvg(1400, 560), 1400));

console.log("Icons written to public/icons and store/");
