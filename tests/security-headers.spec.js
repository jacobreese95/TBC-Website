// Security headers (finding D-3), branch fix/security-headers.
// The QA static server does not read Cloudflare's _headers file, so these tests read
// _headers and add its headers to every same-origin response, the way Workers static
// assets do in production. They then check that no page reports a CSP violation.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.resolve(__dirname, "..");
const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html", "admin.html"];

// Parse the "/*" block of _headers into a lowercase-name -> value map.
function readHeadersFile() {
  const text = fs.readFileSync(path.join(ROOT, "_headers"), "utf8");
  const headers = {};
  let inAll = false;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    if (!/^\s/.test(raw)) { inAll = raw.trim() === "/*"; continue; }
    if (!inAll) continue;
    const i = raw.indexOf(":");
    if (i > 0) headers[raw.slice(0, i).trim().toLowerCase()] = raw.slice(i + 1).trim();
  }
  return headers;
}

function cspDirectives(csp) {
  const out = {};
  for (const part of csp.split(";")) {
    const [name, ...vals] = part.trim().split(/\s+/);
    if (name) out[name.toLowerCase()] = vals;
  }
  return out;
}

const sha256 = (s) => "'sha256-" + crypto.createHash("sha256").update(s, "utf8").digest("base64") + "'";

test.describe("_headers file", () => {
  const h = readHeadersFile();

  test("is in the assets root and not excluded by .assetsignore", () => {
    expect(fs.existsSync(path.join(ROOT, "_headers"))).toBe(true);
    const ignore = fs.readFileSync(path.join(ROOT, ".assetsignore"), "utf8").split(/\r?\n/).map((l) => l.trim());
    for (const pat of ignore) expect(["_headers", "/_headers", "_headers*", "*"].includes(pat), `.assetsignore excludes _headers (${pat})`).toBe(false);
  });

  test("contains every required security header", () => {
    for (const name of ["content-security-policy", "strict-transport-security", "x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy"]) {
      expect(h[name], `missing ${name}`).toBeTruthy();
    }
    expect(h["strict-transport-security"]).toBe("max-age=31536000; includeSubDomains");
    expect(h["strict-transport-security"]).not.toMatch(/preload/i);
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["x-frame-options"]).toMatch(/^(DENY|SAMEORIGIN)$/);
    for (const f of ["camera", "microphone", "geolocation", "payment", "usb"]) {
      expect(h["permissions-policy"], `Permissions-Policy should turn off ${f}`).toMatch(new RegExp(`\\b${f}=\\(\\)`));
    }
  });

  test("CSP has the required baseline directives", () => {
    const d = cspDirectives(h["content-security-policy"]);
    expect(d["default-src"]).toEqual(["'self'"]);
    expect(d["object-src"]).toEqual(["'none'"]);
    expect(d["base-uri"]).toEqual(["'self'"]);
    expect(d["frame-ancestors"]).toEqual(["'none'"]);
    expect(h["x-frame-options"]).toBe("DENY");
    expect(d["form-action"]).toContain("'self'");
    expect(d["form-action"]).toContain("https://formsubmit.co");
    expect(h["content-security-policy"]).toMatch(/upgrade-insecure-requests/);
    // No blanket inline scripts, no eval.
    expect(d["script-src"]).not.toContain("'unsafe-inline'");
    expect(d["script-src"]).not.toContain("'unsafe-hashes'");
    expect(h["content-security-policy"]).not.toContain("'unsafe-eval'");
    expect(d["script-src"]).not.toContain("*");
    expect(d["script-src"]).not.toContain("https:");
  });

  test("every inline script and inline event handler on the public pages is allowed by a CSP hash", () => {
    const d = cspDirectives(h["content-security-policy"]);
    const allowed = new Set(d["script-src"]);
    const missing = [];
    for (const p of PAGES) {
      const src = fs.readFileSync(path.join(ROOT, p), "utf8");
      for (const m of src.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi)) {
        // JSON-LD is a data block, not executed, so CSP does not need a hash for it.
        if (/type\s*=\s*["']?application\/ld\+json/i.test(m[1])) continue;
        if (!allowed.has(sha256(m[2]))) missing.push(`${p}: inline <script> ${sha256(m[2])}`);
      }
      for (const m of src.matchAll(/\son[a-z]+\s*=\s*"([^"]*)"/gi)) {
        if (!allowed.has(sha256(m[1]))) missing.push(`${p}: inline handler ${sha256(m[1])}`);
      }
    }
    expect(missing, "inline code not covered by a script-src hash (update _headers)").toEqual([]);
    if ([...allowed].some((v) => v.startsWith("'sha256-")) && PAGES.some((p) => /\son[a-z]+\s*=/i.test(fs.readFileSync(path.join(ROOT, p), "utf8")))) {
      expect(d["script-src"], "hashes only apply to inline handlers with 'unsafe-hashes'").toContain("'unsafe-hashes'");
    }
  });
});

test.describe("no CSP violations with the _headers policy applied", () => {
  const extra = readHeadersFile();

  async function applyHeaders(page, baseURL) {
    const origin = new URL(baseURL).origin;
    await page.route((url) => url.origin === origin, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), ...extra } });
    });
    await page.addInitScript(() => {
      window.__cspViolations = [];
      document.addEventListener("securitypolicyviolation", (e) => {
        window.__cspViolations.push(`${e.violatedDirective} blocked ${e.blockedURI} (${e.sourceFile || ""}:${e.lineNumber})`);
      });
    });
  }

  function collectConsole(page) {
    const msgs = [];
    page.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) msgs.push(m.text()); });
    return msgs;
  }

  for (const p of PAGES) {
    for (const width of [1280, 390]) {
      test(`${p} at ${width}px reports no CSP violations`, async ({ page, baseURL }) => {
        await page.setViewportSize({ width, height: 900 });
        await applyHeaders(page, baseURL);
        const consoleViolations = collectConsole(page);
        const resp = await page.goto("/" + p, { waitUntil: "load" });
        expect(resp.headers()["content-security-policy"], "CSP header applied to the document").toBe(extra["content-security-policy"]);
        await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
        await page.waitForTimeout(1500);

        // Exercise inline handlers and widgets: mobile menu, visit counters, homepage login dialog.
        if (width < 861) {
          const toggle = page.locator(".menu-toggle");
          if (await toggle.isVisible()) {
            await toggle.click();
            await expect(page.locator("#mainNav")).toHaveClass(/open/);
            await expect(toggle).toHaveAttribute("aria-expanded", "true");
            // Escape still closes the menu and returns focus to the button.
            await page.keyboard.press("Escape");
            await expect(page.locator("#mainNav")).not.toHaveClass(/open/);
            await expect(toggle).toHaveAttribute("aria-expanded", "false");
            await expect(toggle).toBeFocused();
            // Second tap on the button closes it too.
            await toggle.click();
            await expect(page.locator("#mainNav")).toHaveClass(/open/);
            await toggle.click();
            await expect(page.locator("#mainNav")).not.toHaveClass(/open/);
            await expect(toggle).toHaveAttribute("aria-expanded", "false");
          }
        }
        if (p === "visit.html") {
          const kidsPlus = page.locator('[data-count="kids"][data-dir="1"]');
          if (await kidsPlus.count()) await kidsPlus.click();
        }
        const login = page.locator("#openLogin");
        if (await login.count()) {
          await login.first().click({ force: true });
          await expect(page.locator("#loginModal")).toBeVisible();
          await page.waitForTimeout(500);
        }
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(1000);

        // Inline scripts ran (footer year) and fonts loaded.
        await expect(page.locator("#year")).toHaveText(String(new Date().getFullYear()));
        const fonts = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family); });
        expect(fonts).toContain("Outfit");

        const violations = await page.evaluate(() => window.__cspViolations);
        expect([...consoleViolations, ...violations], `CSP violations on ${p}`).toEqual([]);
      });
    }
  }

  test("homepage hero video and poster load under the CSP", async ({ page, baseURL }) => {
    await applyHeaders(page, baseURL);
    const consoleViolations = collectConsole(page);
    const media = [];
    page.on("response", (r) => { if (/welcome\.mp4|hero-poster\.webp/.test(r.url())) media.push(r.url().split("/").pop() + " " + r.status()); });
    await page.goto("/index.html", { waitUntil: "load" });
    await page.waitForTimeout(3000);
    await expect(page.locator("video#heroVideo")).toHaveAttribute("poster", "img/hero-poster.webp");
    expect(media.some((m) => m.startsWith("hero-poster.webp 200"))).toBe(true);
    expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
    expect(consoleViolations).toEqual([]);
  });

  test("visit form may post to FormSubmit (request intercepted, nothing sent)", async ({ page, baseURL }) => {
    await applyHeaders(page, baseURL);
    const consoleViolations = collectConsole(page);
    const attempts = [];
    await page.route("https://formsubmit.co/**", (route) => { attempts.push(route.request().method()); return route.abort(); });
    await page.goto("/visit.html", { waitUntil: "load" });
    await page.evaluate(() => { const f = document.querySelector("form.visit-form"); f.noValidate = true; HTMLFormElement.prototype.submit.call(f); });
    await page.waitForTimeout(1500);
    expect(attempts).toEqual(["POST"]);
    expect(consoleViolations).toEqual([]);
  });

  test("editor-allowed YouTube embeds are not blocked by frame-src", async ({ page, baseURL }) => {
    await applyHeaders(page, baseURL);
    const consoleViolations = collectConsole(page);
    await page.goto("/index.html", { waitUntil: "load" });
    for (const src of ["https://www.youtube.com/embed/dQw4w9WgXcQ", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"]) {
      await page.evaluate((s) => { const f = document.createElement("iframe"); f.src = s; f.title = "csp test"; document.body.appendChild(f); }, src);
    }
    await page.waitForTimeout(4000);
    expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
    expect(consoleViolations).toEqual([]);
  });
});
