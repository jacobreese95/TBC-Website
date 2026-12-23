// Smaller hero video without the intro seek (perf/hero-video).
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.resolve(__dirname, "..");

function mp4Boxes(buf) {
  const boxes = [];
  let off = 0;
  while (off + 8 <= buf.length) {
    let size = buf.readUInt32BE(off);
    const type = buf.toString("latin1", off + 4, off + 8);
    if (size === 1) size = Number(buf.readBigUInt64BE(off + 8));
    if (size === 0) size = buf.length - off;
    boxes.push(type);
    off += size;
  }
  return boxes;
}

test.describe("Hero video perf/hero-video", () => {
  test("welcome-v2.mp4 is smaller than welcome.mp4, H.264 with audio kept, faststart", () => {
    const v2 = fs.readFileSync(path.join(ROOT, "welcome-v2.mp4"));
    const v1 = fs.readFileSync(path.join(ROOT, "welcome.mp4"));
    expect(v2.length).toBeLessThan(v1.length * 0.8);
    expect(v2.toString("latin1").includes("avc1")).toBe(true);
    expect(v2.toString("latin1").includes("mp4a")).toBe(true);
    const boxes = mp4Boxes(v2);
    expect(boxes.indexOf("moov")).toBeGreaterThan(-1);
    expect(boxes.indexOf("moov")).toBeLessThan(boxes.indexOf("mdat"));
  });

  test("homepage uses welcome-v2.mp4 and the inline script no longer seeks past a 3.6 s intro", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("video#heroVideo source")).toHaveAttribute("src", "welcome-v2.mp4");
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    expect(html).not.toContain("START_OFFSET");
    const video = page.locator("video#heroVideo");
    await expect(video).toHaveAttribute("poster", "img/hero-poster.webp");
    expect(await video.evaluate((v) => v.muted && v.hasAttribute("playsinline") && v.loop)).toBe(true);
  });

  test("hero plays from the start without seeking, and the inline script hash is allowed by the CSP", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => { const v = document.getElementById("heroVideo"); return v && v.readyState >= 2 && !v.classList.contains("hero-video-seeking"); }, null, { timeout: 15000 });
    const st = await page.evaluate(() => { const v = document.getElementById("heroVideo"); return { t: v.currentTime, paused: v.paused, duration: v.duration }; });
    expect(st.paused).toBe(false);
    expect(st.duration).toBeGreaterThan(16.5);
    expect(st.duration).toBeLessThan(17.5);
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)].filter((m) => !/ld\+json/.test(m[1]));
    const csp = fs.readFileSync(path.join(ROOT, "_headers"), "utf8");
    for (const m of inline) {
      const h = crypto.createHash("sha256").update(m[2], "utf8").digest("base64");
      expect(csp).toContain("'sha256-" + h + "'");
    }
  });
});
