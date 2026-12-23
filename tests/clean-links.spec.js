// Clean internal links (perf/clean-internal-links): internal page links use
// root-relative extensionless paths (/, /visit, /events, /about, /sermons,
// /give, /contact, /privacy) so clicks skip Cloudflare's 307 .html redirect.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const HTML_FILES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html", "404.html", "admin.html"];
const CLEAN_ROUTES = ["/", "/visit", "/events", "/about", "/sermons", "/give", "/contact", "/privacy"];

test.describe("Clean internal links", () => {
  test("no internal link in HTML, ministry-bar.js or plan-visit.js ends in .html", () => {
    const bad = [];
    for (const f of HTML_FILES) {
      const html = fs.readFileSync(path.join(ROOT, f), "utf8");
      for (const m of html.matchAll(/\bhref="([^"]*)"/g)) {
        const u = m[1];
        if (/^(https?:|mailto:|tel:|#|data:)/i.test(u)) continue;
        if (/\.html?(?:[?#]|$)/i.test(u)) bad.push(f + ": " + u);
      }
    }
    for (const jsFile of ["js/ministry-bar.js", "js/plan-visit.js"]) {
      const js = fs.readFileSync(path.join(ROOT, jsFile), "utf8");
      for (const m of js.matchAll(/href="([^"]*)"/g)) {
        const u = m[1];
        if (/^(https?:|mailto:|tel:|#|data:)/i.test(u)) continue;
        if (/\.html?(?:[?#]|$)/i.test(u)) bad.push(jsFile + ": " + u);
      }
    }
    expect(bad).toEqual([]);
  });

  test("every clean route returns 200 on the static server", async ({ request }) => {
    for (const r of CLEAN_ROUTES) {
      const res = await request.get(r);
      expect(res.status(), r).toBe(200);
    }
  });
});
