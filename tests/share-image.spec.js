// Social share image (seo/share-image): every page used to point og:image and
// twitter:image at the 180x180 apple-touch icon with twitter:card "summary", so
// shared links showed a small square logo. They now point at a 1200x630 image
// and use the large card.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html", "404.html"];
const SHARE = "https://tbc-website.jacobreese95.workers.dev/img/og-share.jpg";

function jpegSize(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error("not a JPEG");
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error("no SOF marker");
}

test.describe("Social share image", () => {
  test("img/og-share.jpg is a 1200x630 JPEG under 300 KB", () => {
    const buf = fs.readFileSync(path.join(ROOT, "img", "og-share.jpg"));
    expect(jpegSize(buf)).toEqual({ width: 1200, height: 630 });
    expect(buf.length).toBeLessThan(300 * 1024);
  });

  for (const page of PAGES) {
    test(page + " points og:image and twitter:image at the large share image", () => {
      const html = fs.readFileSync(path.join(ROOT, page), "utf8");
      const meta = (attr, name) => {
        const m = html.match(new RegExp('<meta ' + attr + '="' + name + '" content="([^"]*)">', "g")) || [];
        return m.map((s) => s.replace(/^.*content="([^"]*)">$/, "$1"));
      };
      expect(meta("property", "og:image"), "og:image").toEqual([SHARE]);
      expect(meta("property", "og:image:width")).toEqual(["1200"]);
      expect(meta("property", "og:image:height")).toEqual(["630"]);
      expect(meta("property", "og:image:alt")[0] || "").not.toBe("");
      expect(meta("name", "twitter:image")).toEqual([SHARE]);
      expect(meta("name", "twitter:card")).toEqual(["summary_large_image"]);
      expect(html).not.toContain('og:image" content="https://tbc-website.jacobreese95.workers.dev/img/icons/apple-touch-icon.png"');
    });
  }
});
