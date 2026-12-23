// Auth without the compat popup/redirect helper (fix/auth-modular-no-apijs).
// The compat auth SDK loaded https://apis.google.com/js/api.js, which the CSP
// blocks, so WebKit logged a CSP error on every homepage visit. Auth now uses
// the modular SDK with initializeAuth and no popupRedirectResolver, and the
// Firebase Auth helper iframe origin is no longer in frame-src.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test.describe("Modular Firebase auth, strict CSP", () => {
  test("site-content.js loads the modular SDK, not the compat auth SDK", () => {
    const js = read("js/site-content.js");
    expect(js).not.toContain("firebase-auth-compat.js");
    expect(js).not.toMatch(/["']https:\/\/apis\.google\.com/);
    expect(js).toContain("firebase-auth.js");
    expect(js).toContain("initializeAuth(app, {");
    expect(js).toContain("persistence: [authMod.indexedDBLocalPersistence, authMod.browserLocalPersistence]");
    // initializeAuth is called with only the persistence option (no popup/redirect resolver argument).
    expect(js).toMatch(/initializeAuth\(app, \{\s*persistence: \[authMod\.indexedDBLocalPersistence, authMod\.browserLocalPersistence\]\s*\}\);/);
  });

  test("the Firebase Auth helper iframe origin is not in the CSP anywhere", () => {
    for (const f of ["_headers", "src/worker.mjs", "CHANGES-security-headers.md"]) {
      const csp = read(f).split(/\r?\n/).filter((l) => l.includes("Content-Security-Policy:")).join("\n");
      expect(csp, f).not.toContain("firebaseapp.com");
    }
  });

  test("the CSP is not loosened: no apis.google.com, same script sources", async () => {
    const csp = read("_headers").split(/\r?\n/).find((l) => l.includes("Content-Security-Policy:"));
    expect(csp).toBeTruthy();
    expect(csp).not.toContain("apis.google.com");
    const scriptSrc = /script-src ([^;]*)/.exec(csp)[1].trim().split(/\s+/);
    expect(scriptSrc.filter((s) => !s.startsWith("'sha256-"))).toEqual(["'self'", "https://www.gstatic.com", "https://cdn.jsdelivr.net"]);
    const frameSrc = /frame-src ([^;]*)/.exec(csp)[1].trim().split(/\s+/);
    expect(frameSrc).toEqual([
      "https://www.youtube.com", "https://youtube.com", "https://www.youtube-nocookie.com", "https://youtube-nocookie.com",
      "https://player.vimeo.com", "https://www.google.com", "https://maps.google.com",
    ]);
  });
});
