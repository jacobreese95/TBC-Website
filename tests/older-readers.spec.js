// Older-reader accessibility (a11y/older-readers): same standard as church app PR #71
// (jacobreese95/TBC-APP fix/older-user-usability). Measurement follows PR #71's
// tests/older-user-usability.spec.js: visible text nodes via a TreeWalker with the same
// skips (script/style/noscript/template/option, [hidden], [aria-hidden=true], display:none,
// visibility:hidden, zero-size and 1px screen-reader-only boxes), threshold 15.99px;
// tap targets from getBoundingClientRect with threshold 43.99px; zoom block from the
// viewport meta (user-scalable / maximum-scale); labels via el.labels; contrast via WCAG
// relative luminance. PR #71 did not use axe-core, so neither does this spec.
// Added here for the main site: 200% page zoom = half-width viewports (640px for a 1280px
// desktop, 195px for a 390px phone), and hero text contrast sampled from rendered pixels
// over the poster and video frames.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html", "404.html"];
const ROOT = path.resolve(__dirname, "..");

async function ready(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => { const l = document.querySelector("link[data-async-style]"); return !l || l.media === "all"; });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
}

async function open(page, p, login) {
  await page.goto("/" + p + "?pv=off");
  await ready(page);
  if (login) {
    await page.locator("#openLogin").click();
    await expect(page.locator("#loginModal")).toBeVisible();
    await page.waitForTimeout(400);
  }
}

// PR #71 smallText(), returning details.
async function smallText(page) {
  return page.evaluate(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue.trim()) continue;
      const el = n.parentElement;
      if (!el || ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "OPTION"].includes(el.tagName)) continue;
      if (el.closest('[hidden], [aria-hidden="true"]')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.width <= 1 && r.height <= 1) continue;
      const px = parseFloat(cs.fontSize);
      if (px < 15.99) out.push(px.toFixed(2) + "px <" + el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/).join(".") : "") + '> "' + n.nodeValue.trim().slice(0, 30) + '"');
    }
    return [...new Set(out)];
  });
}

async function smallTargets(page) {
  return page.evaluate(() => {
    const sel = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"]';
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('[hidden], [aria-hidden="true"]')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      let r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.width <= 1 && r.height <= 1) continue; // skip links, visible on focus
      if (el.type === "checkbox" || el.type === "radio") {
        const lab = el.closest("label") || (el.id && document.querySelector('label[for="' + CSS.escape(el.id) + '"]'));
        if (lab) { const lr = lab.getBoundingClientRect(); if (lr.width * lr.height > r.width * r.height) r = lr; }
      }
      // WCAG 2.5.8 inline exception: a link inside a sentence of text.
      if (el.tagName === "A" && cs.display === "inline" && (el.parentElement.textContent || "").trim().length > el.textContent.trim().length + 1) continue;
      if (r.width < 43.99 || r.height < 43.99) out.push(el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/)[0] : "") + ' "' + (el.innerText || el.value || el.getAttribute("aria-label") || "").trim().slice(0, 28) + '" ' + r.width.toFixed(1) + "x" + r.height.toFixed(1));
    }
    return out;
  });
}

async function overflowPx(page) {
  return page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
}

// Solid-background contrast for every visible text node (same visibility rules as smallText).
async function contrastFails(page) {
  return page.evaluate(() => {
    const parse = (s) => { const m = s.match(/[\d.]+/g); if (!m) return [0, 0, 0, 0]; const v = m.map(Number); if (v.length === 3) v.push(1); return v; };
    const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat([1]);
    const fails = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue.trim()) continue;
      const el = n.parentElement;
      if (!el || ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "OPTION"].includes(el.tagName)) continue;
      if (el.closest('[hidden], [aria-hidden="true"]') || el.closest(":disabled")) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || (r.width <= 1 && r.height <= 1)) continue;
      // Text over the hero video/poster is checked from pixels in the hero test below.
      if (el.closest(".hero-full") || el.closest("body[data-page='home'] .site-header.overlay")) continue;
      let bg = [255, 255, 255, 1];
      const layers = [];
      for (let e = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] === 1) break;
      }
      for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
      let fg = parse(cs.color);
      let op = 1;
      for (let e = el; e && e !== document.body; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
      fg = over([fg[0], fg[1], fg[2], (fg.length > 3 ? fg[3] : 1) * op], bg);
      const a = lum(fg), b = lum(bg);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
      const need = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
      if (ratio < need - 0.005) fails.push(ratio.toFixed(2) + "/" + need + " <" + el.tagName.toLowerCase() + '> "' + n.nodeValue.trim().slice(0, 30) + '" ' + cs.color);
    }
    return fails;
  });
}

async function unlabeledFields(page) {
  return page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]), select, textarea')) {
      if (el.closest('[aria-hidden="true"]') || getComputedStyle(el).display === "none") continue; // spam honeypot
      const byLabel = el.labels && [...el.labels].some((l) => l.textContent.trim().length > 0);
      const byAria = (el.getAttribute("aria-label") || "").trim().length > 0;
      const byIds = (el.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean).some((id) => { const t = document.getElementById(id); return t && t.textContent.trim().length > 0; });
      if (!byLabel && !byAria && !byIds) out.push((el.id || el.name || el.type) + " (placeholder is not a label)");
    }
    return out;
  });
}

const VIEWS = [["index.html", false], ...PAGES.slice(1).map((p) => [p, false]), ["index.html", true]];
const name = (p, login) => p + (login ? " with login modal open" : "");

test.describe("Older-reader accessibility (app PR #71 standard)", () => {
  for (const [p, login] of VIEWS) {
    for (const w of [390, 1280]) {
      test(name(p, login) + " at " + w + "px: visible text is at least 16px", async ({ page }) => {
        await page.setViewportSize({ width: w, height: 844 });
        await open(page, p, login);
        expect(await smallText(page)).toEqual([]);
        if (w === 390) {
          // Mobile menu open: its links are visible text too.
          const toggle = page.locator(".menu-toggle");
          if (await toggle.isVisible()) {
            if (login) await page.locator("#loginClose").click();
            await toggle.click();
            await expect(page.locator("#mainNav")).toBeVisible();
            expect(await smallText(page)).toEqual([]);
          }
        }
      });
    }

    for (const w of [320, 390, 768]) {
      test(name(p, login) + " at " + w + "px: tap targets are at least 44x44", async ({ page }) => {
        await page.setViewportSize({ width: w, height: 844 });
        await open(page, p, login);
        expect(await smallTargets(page)).toEqual([]);
        if (!login) {
          await page.locator(".menu-toggle").click();
          await expect(page.locator("#mainNav")).toBeVisible();
          expect(await smallTargets(page)).toEqual([]);
        }
      });
    }

    for (const [label, w] of [["200% zoom of 1280 desktop (640px)", 640], ["200% zoom of 390 phone (195px)", 195]]) {
      test(name(p, login) + ": no sideways scroll at " + label, async ({ page }) => {
        await page.setViewportSize({ width: w, height: 800 });
        await open(page, p, login);
        expect(await overflowPx(page), "horizontal overflow px").toBeLessThanOrEqual(0);
        if (login) {
          const m = await page.locator("#loginModal").evaluate((el) => el.scrollWidth - el.clientWidth);
          expect(m, "login modal horizontal overflow px").toBeLessThanOrEqual(0);
        }
      });
    }

    test(name(p, login) + ": text meets WCAG AA contrast", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, p, login);
      expect(await contrastFails(page)).toEqual([]);
    });

    test(name(p, login) + ": every form field has a linked label", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, p, login);
      if (p === "visit.html") {
        // Show the dynamic kid-age selects.
        const more = page.locator('[data-count="kids"][data-dir="1"]');
        if (await more.count()) { await more.click(); await more.click(); }
      }
      expect(await unlabeledFields(page)).toEqual([]);
      if (login) {
        await expect(page.locator('label[for="loginEmail"]')).toHaveCount(1);
        await expect(page.locator('label[for="loginPassword"]')).toHaveCount(1);
        expect(await page.locator("#loginEmail").evaluate((el) => el.labels.length)).toBe(1);
        expect(await page.locator("#loginPassword").evaluate((el) => el.labels.length)).toBe(1);
      }
    });
  }

  test("visit form counters are named for assistive tech", async ({ page }) => {
    await page.goto("/visit.html?pv=off");
    const btns = page.locator("[data-count]");
    expect(await btns.count()).toBeGreaterThanOrEqual(4);
    for (const b of await btns.all()) expect((await b.getAttribute("aria-label")) || "").not.toBe("");
  });

  test("no page blocks pinch zoom (viewport meta, body touch-action)", async ({ page }) => {
    for (const p of PAGES) {
      const html = fs.readFileSync(path.join(ROOT, p), "utf8");
      const m = html.match(/<meta[^>]*name=["']viewport["'][^>]*>/i);
      expect(m, p + " viewport meta").not.toBeNull();
      expect(m[0], p).not.toMatch(/user-scalable\s*=\s*(no|0)|maximum-scale/i);
    }
    for (const p of PAGES) {
      await page.goto("/" + p + "?pv=off");
      const ta = await page.evaluate(() => [getComputedStyle(document.body).touchAction, getComputedStyle(document.documentElement).touchAction]);
      expect(ta, p).not.toContain("none");
    }
  });

  test("hero text meets WCAG AA over the poster and video frames (pixel sampling)", async ({ page }) => {
    test.setTimeout(180_000);
    const fails = [];
    for (const w of [390, 1280]) {
      await page.setViewportSize({ width: w, height: 844 });
      // The test static server ignores Range requests, so Chromium cannot seek the hero video
      // (it stays hidden behind the poster). Serve welcome.mp4 with Range support here so the
      // video frames are actually rendered and sampled.
      await page.route("**/welcome.mp4", (route) => {
        const buf = fs.readFileSync(path.join(ROOT, "welcome.mp4"));
        const range = route.request().headers()["range"];
        const m = range && /bytes=(\d+)-(\d*)/.exec(range);
        if (!m) return route.fulfill({ status: 200, headers: { "Content-Type": "video/mp4", "Accept-Ranges": "bytes" }, body: buf });
        const start = Number(m[1]), end = m[2] ? Number(m[2]) : buf.length - 1;
        return route.fulfill({ status: 206, headers: { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Range": "bytes " + start + "-" + end + "/" + buf.length }, body: buf.subarray(start, end + 1) });
      });
      await open(page, "index.html", false);
      await page.waitForFunction(() => { const v = document.querySelector(".hero-full video"); return v && v.readyState >= 2 && !v.classList.contains("hero-video-seeking"); }, null, { timeout: 15000 });
      const dur = await page.evaluate(() => {
        const v = document.querySelector(".hero-full video");
        if (!v) return 0;
        // Keep it paused: the page script may call play() again, so re-pause on every play event.
        v.autoplay = false; v.loop = false;
        v.addEventListener("play", () => v.pause());
        v.pause();
        return v.duration || 0;
      });
      const times = [null];
      for (let t = 3.6; t < Math.min(dur, 20.5); t += (Math.min(dur, 20.5) - 3.6) / 6) times.push(t); // content runs 3.6 s to 20.5 s (intro skipped, loops before the outro)
      for (const t of times) {
        if (t !== null) {
          const at = await page.evaluate((t) => new Promise((res) => { const v = document.querySelector(".hero-full video"); const onSeeked = () => { if (Math.abs(v.currentTime - t) < 0.1) { v.removeEventListener("seeked", onSeeked); res(v.currentTime); } }; v.addEventListener("seeked", onSeeked); v.currentTime = t; setTimeout(() => res(-1), 5000); }), t);
          expect(Math.abs(at - t), "video seeked to " + t).toBeLessThan(0.1);
          await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
          await page.waitForTimeout(250);
        }
        const runs = await page.evaluate(() => {
          const out = [];
          for (const el of document.querySelectorAll(".hero-full *, .site-header.overlay *, .site-header.overlay")) {
            for (const n of el.childNodes) {
              if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
              const cs = getComputedStyle(el);
              if (cs.visibility === "hidden" || cs.display === "none") continue;
              const rg = document.createRange();
              rg.selectNodeContents(n);
              for (const r of rg.getClientRects()) {
                if (!r.width || !r.height) continue;
                let op = 1;
                for (let e = el; e && e !== document.body; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
                const size = parseFloat(cs.fontSize), wt = parseInt(cs.fontWeight, 10) || 400;
                out.push({ text: n.nodeValue.trim().slice(0, 22), rect: [r.left, r.top, r.right, r.bottom], color: cs.color, op, large: size >= 24 || (size >= 18.66 && wt >= 700) });
              }
            }
          }
          return out;
        });
        expect(runs.length).toBeGreaterThan(4);
        await page.evaluate(() => {
          const st = document.createElement("style");
          st.id = "hideHeroText";
          st.textContent = ".hero-full *, .site-header.overlay * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; }";
          document.head.appendChild(st);
        });
        const buf = await page.screenshot();
        await page.evaluate(() => document.getElementById("hideHeroText").remove());
        const worst = await page.evaluate(async ({ b64, runs }) => {
          const img = new Image();
          img.src = "data:image/png;base64," + b64;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width; c.height = img.height;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0);
          const data = ctx.getImageData(0, 0, c.width, c.height).data;
          const lum = (p) => { const [r, g, b] = p.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
          const res = [];
          for (const run of runs) {
            const fg0 = run.color.match(/[\d.]+/g).map(Number);
            const [x0, y0, x1, y1] = run.rect.map(Math.round);
            let min = 99;
            for (let y = Math.max(0, y0); y < Math.min(c.height, y1); y++) for (let x = Math.max(0, x0); x < Math.min(c.width, x1); x++) {
              const i = (y * c.width + x) * 4;
              const px = [data[i], data[i + 1], data[i + 2]];
              const fg = [0, 1, 2].map((k) => fg0[k] * run.op + px[k] * (1 - run.op));
              const a = lum(fg), b = lum(px);
              min = Math.min(min, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
            }
            res.push({ text: run.text, ratio: min, need: run.large ? 3 : 4.5 });
          }
          return res;
        }, { b64: buf.toString("base64"), runs });
        for (const r of worst) if (r.ratio < r.need - 0.005) fails.push(w + "px " + (t === null ? "poster" : "t=" + t.toFixed(1)) + ' "' + r.text + '" ' + r.ratio.toFixed(2) + "/" + r.need);
      }
    }
    expect(fails).toEqual([]);
  });

  // Ministry bar labels (orchestrator addition): 16px at every breakpoint, navy #0D1B40 kept,
  // logo boxes 240x80 desktop / 180x60 at <=860px, labels fit without sideways scroll.
  for (const p of PAGES) {
    for (const w of [195, 320, 360, 380, 390, 768, 860, 861, 1280]) {
      test(p + " at " + w + "px: ministry bar labels are 16px, navy, boxes unchanged, no sideways scroll", async ({ page }) => {
        await page.setViewportSize({ width: w, height: 800 });
        await open(page, p, false);
        const bar = page.locator(".ministry-bar");
        await expect(bar).toHaveCount(1);
        const m = await bar.evaluate((bar) => {
          const labels = [...bar.querySelectorAll("a > span:not(.ministry-logo)")];
          return {
            count: labels.length,
            labels: labels.map((l) => {
              const rg = document.createRange();
              rg.selectNodeContents(l);
              const rects = [...rg.getClientRects()];
              const link = l.parentElement.getBoundingClientRect();
              return { text: l.textContent.trim(), size: parseFloat(getComputedStyle(l).fontSize), color: getComputedStyle(l).color, lines: rects.length, fits: rects.every((r) => r.left >= link.left - 0.5 && r.right <= link.right + 0.5 && r.right <= window.innerWidth + 0.5) };
            }),
            boxes: [...bar.querySelectorAll(".ministry-logo")].map((b) => { const r = b.getBoundingClientRect(); return Math.round(r.width) + "x" + Math.round(r.height); }),
            overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
          };
        });
        expect(m.count).toBe(3);
        expect(m.labels.map((l) => l.text)).toEqual(["Church", "Generation One", "Academy"]);
        for (const l of m.labels) {
          expect(l.size, l.text + " font-size").toBeGreaterThanOrEqual(15.99);
          expect(l.color, l.text + " colour").toBe("rgb(13, 27, 64)");
          expect(l.fits, l.text + " fits its link").toBe(true);
        }
        const box = w <= 860 ? "180x60" : "240x80";
        expect(m.boxes).toEqual([box, box, box]);
        expect(m.overflow, "horizontal overflow px").toBeLessThanOrEqual(0);
      });
    }
  }
});
