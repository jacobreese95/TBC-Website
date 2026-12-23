// Media and image caching (perf/media-cache): _headers gives the hero video,
// images and favicon a 1-day cache with a week of stale-while-revalidate, while
// HTML, CSS, JS and content.json keep Cloudflare's default revalidation.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const EXPECTED = "public, max-age=86400, stale-while-revalidate=604800";
<<<<<<< HEAD
const CACHED = ["/welcome.mp4", "/welcome-v2.mp4", "/tbc-logo-clear.png", "/tbc-logo.png", "/TBA.png", "/people-of-tbc.jpg", "/img/*", "/favicon.ico"];
=======
const CACHED = ["/welcome.mp4", "/tbc-logo-clear.png", "/tbc-logo.png", "/TBA.png", "/people-of-tbc.jpg", "/people-of-tbc.webp", "/tbc-logo-clear-576.png", "/tbc-logo-clear-864.png", "/img/*", "/favicon.ico"];
>>>>>>> origin/perf/image-delivery

function rules() {
  const out = {};
  let cur = null;
  for (const raw of fs.readFileSync(path.join(ROOT, "_headers"), "utf8").split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    if (!/^\s/.test(raw)) { cur = raw.trim(); out[cur] = out[cur] || {}; continue; }
    const i = raw.indexOf(":");
    if (cur && i > 0) out[cur][raw.slice(0, i).trim().toLowerCase()] = raw.slice(i + 1).trim();
  }
  return out;
}

test.describe("Media and image cache headers", () => {
  const r = rules();
  test("video, images and favicon are cacheable for a day", () => {
    for (const p of CACHED) expect(r[p] && r[p]["cache-control"], p).toBe(EXPECTED);
  });

  test("every root image file is covered", () => {
    const rootImages = fs.readdirSync(ROOT).filter((f) => /\.(png|jpe?g|webp|gif|ico)$/i.test(f)).map((f) => "/" + f);
    expect(rootImages.filter((f) => !CACHED.includes(f))).toEqual([]);
  });

  test("HTML, CSS, JS and content.json are not given a long cache", () => {
    for (const [p, h] of Object.entries(r)) {
      if (CACHED.includes(p)) continue;
      expect(h["cache-control"], p).toBeUndefined();
    }
  });

  test("the /* security headers are unchanged", () => {
    for (const name of ["content-security-policy", "strict-transport-security", "x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy"]) {
      expect(r["/*"][name], name).toBeTruthy();
    }
  });
});
