// Unit checks for the Plan Your Visit prompt script (ux/plan-visit), run with node --test.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const src = fs.readFileSync(path.join(__dirname, "..", "js", "plan-visit.js"), "utf8");

test("plan-visit.js guards every storage access with try/catch", () => {
  const uses = src.match(/(localStorage|sessionStorage)/g) || [];
  assert.ok(uses.length > 0);
  assert.match(src, /try \{ return window\[kind\]; \} catch/);
  assert.match(src, /try \{ return s \? s\.getItem\(key\) : null; \} catch/);
  assert.match(src, /try \{ if \(s\) s\.setItem\(key, val\); \} catch/);
});

test("plan-visit.js uses a 14 day suppression, 20 s delay and 40% scroll trigger", () => {
  assert.match(src, /SUPPRESS_MS = 14 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(src, /DELAY_MS = 20000/);
  assert.match(src, /SCROLL_FRACTION = 0\.4/);
});

test("plan-visit.js is loaded on every public page after the ministry bar", () => {
  for (const p of ["index.html", "visit.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"]) {
    const html = fs.readFileSync(path.join(__dirname, "..", p), "utf8");
    const m = html.indexOf("js/ministry-bar.js");
    const c = html.indexOf("js/plan-visit.js");
    assert.ok(c > m && m > 0, p);
  }
});
