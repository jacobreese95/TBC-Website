// Phase P2 visual editor Playwright tests (stubbed Firebase, zero live writes).
const { test, expect } = require("@playwright/test");

function makeFirebaseStub({ signedIn, isAdmin, initialDoc }) {
  return ({ signedIn, isAdmin, initialDoc }) => {
    window.__savedWrites = [];
    const user = signedIn
      ? {
          uid: isAdmin ? "admin-uid" : "member-uid",
          getIdTokenResult: () => Promise.resolve({ claims: { admin: !!isAdmin } })
        }
      : null;

    window.firebase = {
      __stub: true,
      apps: [],
      initializeApp: function () { this.apps.push({}); },
      auth: function () {
        return {
          onAuthStateChanged: function (cb) { setTimeout(() => cb(user), 10); },
          signOut: function () { return Promise.resolve(); },
          signInWithEmailAndPassword: function () { return Promise.resolve(); }
        };
      },
      firestore: function () {
        return {
          collection: function (col) {
            return {
              orderBy: function () {
                return {
                  limit: function () {
                    return {
                      get: function () {
                        return Promise.resolve({
                          empty: true,
                          forEach: function () {}
                        });
                      }
                    };
                  }
                };
              },
              doc: function (docId) {
                return {
                  get: function () {
                    if (col === "website" && docId === "home" && initialDoc) {
                      return Promise.resolve({ exists: true, data: () => initialDoc });
                    }
                    if (col === "users") {
                      return Promise.resolve({
                        exists: true,
                        data: () => ({ role: isAdmin ? "admin" : "member", approved: !!isAdmin })
                      });
                    }
                    return Promise.resolve({ exists: false, data: () => ({}) });
                  },
                  set: function (payload) {
                    window.__savedWrites.push({ col, docId, payload });
                    return Promise.resolve();
                  }
                };
              }
            };
          }
        };
      }
    };
  };
}

test.describe("Phase P2 visual editor", () => {
  test("non-admin and logged-out visitors see no editor UI", async ({ page }) => {
    await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: false, initialDoc: null }), {
      signedIn: true,
      isAdmin: false,
      initialDoc: null
    });
    await page.goto("/", { waitUntil: "load" });
    await page.waitForTimeout(150);
    await expect(page.locator("#tbcEditBar")).toHaveCount(0);
    await expect(page.locator("#tbcEditorPanel")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveClass(/editing/);
  });

  test("admin can edit blocks, styles, layout, reorder, pick local assets, undo/redo and save v1 doc", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: true, initialDoc: null }), {
      signedIn: true,
      isAdmin: true,
      initialDoc: null
    });
    await page.goto("/", { waitUntil: "load" });

    // Toolbar and side panel appear for admin
    await expect(page.locator("#tbcEditBar")).toBeVisible();
    await expect(page.locator("#tbcEditorPanel")).toBeVisible();
    await expect(page.locator("#tbcDirtyBadge")).toHaveText("Saved");

    // Add a ghost button block and verify it renders
    await page.selectOption("#tbcAddType", "button");
    await page.click("#tbcAddBlockBtn");
    await expect(page.locator("#tbcDirtyBadge")).toHaveText("Unsaved changes");
    await page.selectOption("#tbcPropVariant", "ghost");
    await expect(page.locator('[data-block-group="features"] .tb-button.btn-ghost')).toBeVisible();

    // Add a heading with visualSize h4 and center alignment + teal bg
    await page.selectOption("#tbcAddType", "heading");
    await page.click("#tbcAddBlockBtn");
    await page.fill("#tbcPropText", "Ministry Highlights");
    await page.locator("#tbcPropText").dispatchEvent("change");
    await page.selectOption("#tbcPropVisualSize", "h4");
    await page.selectOption("#tbcStyleAlign", "center");
    await expect(page.locator('[data-block-group="features"] .tb-size-h4')).toHaveText("Ministry Highlights");

    // Move up & verify undo/redo
    await page.click("#tbcMoveUp");
    await expect(page.locator("#tbcUndo")).toBeEnabled();
    await page.click("#tbcUndo");
    await expect(page.locator("#tbcRedo")).toBeEnabled();
    await page.click("#tbcRedo");

    // Open image picker from a logo block and verify uploads disabled message + local logo pick
    await page.selectOption("#tbcAddType", "logo");
    await page.click("#tbcAddBlockBtn");
    await page.getByRole("button", { name: "Choose logo" }).click();
    await expect(page.locator("#photoPicker")).toBeVisible();
    await expect(page.locator("#pickerUploadNote")).toHaveText("Photo uploads are turned off until image hosting is set up.");
    await expect(page.locator("#pickerUpload")).toHaveCount(0);
    await expect(page.locator("#photoPicker").getByText("Add a new photo")).toHaveCount(0);
    await expect(page.locator("#cmsSave")).toHaveText("Save & Publish");
    await expect(page.locator("#tbcTemplatePartsNote")).toHaveText("Ministry bar & footer are locked site-wide template parts.");
    await expect(page.locator(".picker-logo-tile").first()).toHaveCSS("background-color", "rgb(74, 90, 114)");
    await expect(page.locator(".picker-grid img").first()).toHaveCSS("object-fit", "contain");
    await page.getByRole("button", { name: "Select TBA Seal (Original)" }).click();
    await expect(page.locator("#photoPicker")).toHaveCount(0);
    // TBA seal locks treatment to original
    await expect(page.locator("#tbcPropTreatment")).toBeDisabled();
    await expect(page.locator("#tbcPropTreatment")).toHaveValue("original");

    // Save writes schema v1 doc to website/home and clears dirty state
    await page.click("#cmsSave");
    await expect(page.locator("#cmsMsg")).toHaveText("Saved");
    await expect(page.locator("#tbcDirtyBadge")).toHaveText("Saved");

    const writes = await page.evaluate(() => window.__savedWrites);
    expect(writes.length).toBe(1);
    expect(writes[0].col).toBe("website");
    expect(writes[0].docId).toBe("home");
    expect(writes[0].payload.schemaVersion).toBe(1);
    expect(writes[0].payload.site).toBe("main");
    expect(writes[0].payload.page).toBe("home");
    expect(writes[0].payload.updatedBy).toBeUndefined();
  });
});

function contrast(fg, bg) {
  const lum = (c) => {
    const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}
const rgb = (s) => s.match(/\d+/g).slice(0, 3).map(Number);

test.describe("Phase P2 design review fixes", () => {
  test("disabled Undo uses explicit colours with >= 4.5:1 contrast; Save uses #4f7394", async ({ page }) => {
    await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: true, initialDoc: null }), { signedIn: true, isAdmin: true, initialDoc: null });
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("#tbcEditBar")).toBeVisible();
    const undo = page.locator("#tbcUndo");
    await expect(undo).toBeDisabled();
    const c = await undo.evaluate((el) => { const s = getComputedStyle(el); return { fg: s.color, bg: s.backgroundColor, op: s.opacity }; });
    expect(c.op).toBe("1");
    expect(contrast(rgb(c.fg), rgb(c.bg))).toBeGreaterThanOrEqual(4.5);
    await expect(page.locator("#cmsSave")).toHaveCSS("background-color", "rgb(79, 115, 148)");
  });

  for (const width of [390, 900]) {
    test(`at ${width}px panel targets are >= 44x44 and the toolbar does not cover the panel bottom`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: true, initialDoc: null }), { signedIn: true, isAdmin: true, initialDoc: null });
      await page.goto("/", { waitUntil: "load" });
      await expect(page.locator("#tbcEditorPanel")).toBeVisible();
      const sels = [".tbc-panel-close", ".tbc-swatch", ".tbc-action-row button", ".tbc-block-item"];
      for (const sel of sels) {
        const boxes = await page.locator("#tbcEditorPanel " + sel).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }));
        expect(boxes.length, sel).toBeGreaterThan(0);
        for (const [w, h] of boxes) { expect(w, sel + " width").toBeGreaterThanOrEqual(44); expect(h, sel + " height").toBeGreaterThanOrEqual(44); }
      }
      const pb = await page.locator(".tbc-panel-body").evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
      expect(pb).toBeGreaterThanOrEqual(8.5 * 16);
      // scroll panel to the bottom; last control must be above the toolbar
      await page.locator(".tbc-panel-body").evaluate((el) => { el.scrollTop = el.scrollHeight; });
      const last = await page.locator("#tbcTemplatePartsNote").boundingBox();
      const bar = await page.locator("#tbcEditBar").boundingBox();
      expect(last.y + last.height).toBeLessThanOrEqual(bar.y + 1);
    });
  }

  test("editor controls show the 3px plum focus ring, white inside the toolbar", async ({ page }) => {
    await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: true, initialDoc: null }), { signedIn: true, isAdmin: true, initialDoc: null });
    await page.goto("/", { waitUntil: "load" });
    await page.keyboard.press("Tab");
    await page.locator(".tbc-panel-close").focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    const p = await page.locator(".tbc-panel-close").evaluate((el) => { const s = getComputedStyle(el); return [s.outlineColor, s.outlineWidth, s.outlineStyle, el.matches(":focus-visible")]; });
    expect(p[3]).toBe(true);
    expect(p[0]).toBe("rgb(136, 69, 165)");
    expect(p[1]).toBe("3px");
    await page.locator("#cmsSave").focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    const b = await page.locator("#cmsSave").evaluate((el) => getComputedStyle(el).outlineColor);
    expect(b).toBe("rgb(255, 255, 255)");
  });

  test("login button #loginGo uses #4f7394 with readable white text (>= 4.5:1)", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await page.locator("#openLogin").click();
    const go = page.locator("#loginGo");
    await expect(go).toBeVisible();
    await expect(go).toHaveCSS("background-color", "rgb(79, 115, 148)");
    const c = await go.evaluate((el) => { const s = getComputedStyle(el); return { fg: s.color, bg: s.backgroundColor }; });
    expect(c.fg).toBe("rgb(255, 255, 255)");
    expect(contrast(rgb(c.fg), rgb(c.bg))).toBeGreaterThanOrEqual(4.5);
  });

  for (const width of [390, 900]) {
    test(`at ${width}px editor toolbar buttons are >= 44px tall`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: true, initialDoc: null }), { signedIn: true, isAdmin: true, initialDoc: null });
      await page.goto("/", { waitUntil: "load" });
      await expect(page.locator("#tbcEditBar")).toBeVisible();
      const hs = await page.locator(".edit-bar button").evaluateAll((els) => els.filter((e) => e.getClientRects().length).map((e) => [e.id || e.className, e.getBoundingClientRect().height]));
      expect(hs.length).toBeGreaterThan(0);
      for (const [id, h] of hs) expect(h, id + " height").toBeGreaterThanOrEqual(44);
    });
  }
});

test.describe("Phase P3 homepage text sections", () => {
  const admin = { signedIn: true, isAdmin: true };
  async function openAdmin(page, initialDoc) {
    await page.addInitScript(makeFirebaseStub({ ...admin, initialDoc }), { ...admin, initialDoc });
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("#tbcEditBar")).toBeVisible();
  }

  test("saved homepage text renders for visitors as plain text; missing keys keep static defaults", async ({ page }) => {
    const doc = {
      schemaVersion: 1, site: "main", page: "home",
      fields: {
        "main.home.heroTitleLine1": "Glad You're",
        "main.home.featuresSub": "<img src=x onerror=alert(1)> Plain sub",
        "main.home.stepsCtaContact": "Reach Us"
      }
    };
    await page.addInitScript(makeFirebaseStub({ signedIn: false, isAdmin: false, initialDoc: doc }), { signedIn: false, isAdmin: false, initialDoc: doc });
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator('[data-cms="heroTitleLine1"]')).toHaveText("Glad You're");
    await expect(page.locator('[data-cms="heroTitleLine2"]')).toHaveText("Home.");
    await expect(page.locator('[data-cms="featuresSub"]')).toHaveText("<img src=x onerror=alert(1)> Plain sub");
    await expect(page.locator('[data-cms="featuresSub"] img')).toHaveCount(0);
    await expect(page.locator('[data-cms="stepsCtaContact"]')).toHaveText("Reach Us");
    await expect(page.locator('[data-cms="stepsCtaContact"]').locator("xpath=..")).toHaveAttribute("href", "contact.html");
    await expect(page.locator("#tbcEditBar")).toHaveCount(0);
  });

  test("admin edits hero, times labels and CTA text inline and from the panel; save writes fields to website/home", async ({ page }) => {
    await openAdmin(page, null);
    // inline edit on the hero title
    const line1 = page.locator('[data-cms="heroTitleLine1"]');
    await line1.click();
    await expect(line1).toHaveAttribute("contenteditable", "true");
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Glad You're");
    await page.keyboard.press("Enter");
    await expect(page.locator("#tbcDirtyBadge")).toHaveText("Unsaved changes");
    await expect(line1.locator("xpath=..").locator("br")).toHaveCount(1);

    // clicking an editable button label does not navigate
    const cta = page.locator('[data-cms="heroCtaSermons"]');
    await cta.click();
    await expect(page).toHaveURL(/\/(index\.html)?$/);
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Watch Messages");
    await page.keyboard.press("Enter");
    await expect(cta.locator("xpath=..")).toHaveAttribute("href", "sermons.html");

    // panel edit
    const group = page.locator('#tbcPageText details[data-group="Church app band"]');
    await group.locator("summary").click();
    const appTitle = page.locator("#tbcText-appTitle");
    await appTitle.fill("Stay connected with TBC.");
    await appTitle.press("Tab");
    await expect(page.locator('[data-cms="appTitle"]')).toHaveText("Stay connected with TBC.");

    // undo reverts the panel edit
    await page.click("#tbcUndo");
    await expect(page.locator('[data-cms="appTitle"]')).toHaveText("Stay connected in the church app.");
    await page.click("#tbcRedo");
    await expect(page.locator('[data-cms="appTitle"]')).toHaveText("Stay connected with TBC.");

    await page.click("#cmsSave");
    await expect(page.locator("#cmsMsg")).toHaveText("Saved");
    const writes = await page.evaluate(() => window.__savedWrites);
    expect(writes.length).toBe(1);
    expect(writes[0].col).toBe("website");
    expect(writes[0].docId).toBe("home");
    const f = writes[0].payload.fields;
    expect(writes[0].payload.schemaVersion).toBe(1);
    expect(f["main.home.heroTitleLine1"]).toBe("Glad You're");
    expect(f["main.home.heroCtaSermons"]).toBe("Watch Messages");
    expect(f["main.home.stepsCtaContact"]).toBeUndefined();
    expect(f["main.home.appTitle"]).toBe("Stay connected with TBC.");
    expect(writes[0].payload.lists["main.home.features"].blocks.length).toBe(4);
  });

  test("canonical facts and header/footer are not editable", async ({ page }) => {
    await openAdmin(page, null);
    await expect(page.locator(".times-band .big-time[contenteditable], .times-band .addr[contenteditable]")).toHaveCount(0);
    await expect(page.locator("header [data-cms], footer [data-cms], .ministry-bar [data-cms]")).toHaveCount(0);
    await expect(page.locator("#tbcTemplatePartsNote")).toHaveText("Ministry bar & footer are locked site-wide template parts.");
    await expect(page.locator("#tbcPageText input, #tbcPageText textarea")).toHaveCount(25);
  });

  test("non-admin sees homepage text but no editor controls", async ({ page }) => {
    const doc = { schemaVersion: 1, site: "main", page: "home", fields: { "main.home.appTitle": "Member view" } };
    await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: false, initialDoc: doc }), { signedIn: true, isAdmin: false, initialDoc: doc });
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator('[data-cms="appTitle"]')).toHaveText("Member view");
    await page.locator('[data-cms="appTitle"]').click();
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    await expect(page.locator("#tbcEditBar")).toHaveCount(0);
    await expect(page.locator("#tbcEditorPanel")).toHaveCount(0);
  });
});
