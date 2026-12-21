/** Zips dist/ into release/history-cleaner-v<version>.zip for upload to the Chrome Web Store. */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { zipSync } from "fflate";

const DIST = "dist";
const manifest = JSON.parse(readFileSync(join(DIST, "manifest.json"), "utf8"));

function collect(dir: string, files: Record<string, Uint8Array> = {}) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) collect(path, files);
    else if (!name.endsWith(".map")) files[relative(DIST, path).split(sep).join("/")] = readFileSync(path);
  }
  return files;
}

const files = collect(DIST);
mkdirSync("release", { recursive: true });
const out = join("release", `history-cleaner-v${manifest.version}.zip`);
const zip = zipSync(files, { level: 9 });
writeFileSync(out, zip);

console.log(`${out}  (${Object.keys(files).length} files, ${(zip.length / 1024).toFixed(1)} KB)`);
