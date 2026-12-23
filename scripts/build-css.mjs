#!/usr/bin/env node
// Builds the minified stylesheets that the site serves (perf/minify-css).
//   css/styles.css  (readable source) -> css/styles.min.css  (linked by every page)
//   css/editor.css  (readable source) -> css/editor.min.css  (loaded by js/site-content.js for login/admin)
// Edit the readable sources, then run: npm run build:css
//   npm run build:css            writes the .min.css files
//   npm run check:css  (or --check) fails if a committed .min.css is missing or out of date
// Minified files are committed, so the static deploy needs no build step.
import fs from "node:fs";
import path from "node:path";
import { transform } from "lightningcss";

const root = process.cwd();
const FILES = [
  ["css/styles.css", "css/styles.min.css"],
  ["css/editor.css", "css/editor.min.css"],
];
const check = process.argv.includes("--check");

export function minify(srcPath) {
  const code = fs.readFileSync(path.join(root, srcPath));
  const out = transform({ filename: srcPath, code, minify: true }).code.toString("utf8");
  return "/* Generated from " + srcPath + " by npm run build:css. Do not edit; edit the source. */\n" + out + "\n";
}

let stale = 0;
for (const [src, min] of FILES) {
  const want = minify(src);
  const full = path.join(root, min);
  const have = fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null;
  if (check) {
    if (have !== want) {
      stale++;
      console.error(min + (have === null ? " is missing" : " is out of date") + " (source " + src + "). Run: npm run build:css");
    } else {
      console.log(min + " is up to date with " + src);
    }
  } else if (have !== want) {
    fs.writeFileSync(full, want);
    console.log("wrote " + min + " (" + Buffer.byteLength(want) + " bytes) from " + src + " (" + fs.statSync(path.join(root, src)).size + " bytes)");
  } else {
    console.log(min + " already up to date");
  }
}
process.exit(stale ? 1 : 0);
