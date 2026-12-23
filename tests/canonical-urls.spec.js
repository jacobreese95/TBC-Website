// Canonical URLs (seo/canonical-urls). Cloudflare static assets redirect
// /visit.html to /visit (307), so canonical links, og:url and sitemap entries
// must name the extensionless URL that actually returns 200.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const BASE = "https://tbc-website.jacobreese95.workers.dev";
const PAGES = { "index.html": "/", "visit.html": "/visit", "events.html": "/events", "about.html": "/about", "sermons.html": "/sermons", "give.html": "/give", "contact.html": "/contact", "privacy.html": "/privacy" };

test.describe("Canonical URLs point at pages that return 200", () => {
  for (const [file, route] of Object.entries(PAGES)) {
    test(file + " canonical and og:url are " + route, () => {
      const html = fs.readFileSync(path.join(ROOT, file), "utf8");
      const canon = [...html.matchAll(/<link rel="canonical" href="([^"]*)">/g)].map((m) => m[1]);
      const og = [...html.matchAll(/<meta property="og:url" content="([^"]*)">/g)].map((m) => m[1]);
      expect(canon).toEqual([BASE + route]);
      expect(og).toEqual([BASE + route]);
    });
  }

  test("sitemap lists exactly the 8 canonical URLs, none ending in .html", () => {
    const xml = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
    const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    expect(locs.sort()).toEqual(Object.values(PAGES).map((r) => BASE + r).sort());
    expect(locs.filter((l) => l.endsWith(".html"))).toEqual([]);
  });

  test("the 404 page stays out of the sitemap and has no canonical", () => {
    expect(fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8")).not.toMatch(/404/);
    expect(fs.readFileSync(path.join(ROOT, "404.html"), "utf8")).not.toMatch(/rel="canonical"/);
  });
});
