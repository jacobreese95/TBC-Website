# Editor P3 plan: remaining homepage text sections and shared header/footer text

Branch `feature/editor-p3`, based on main `a590faa` (editor P2 merged as PR #20).

Out of scope until Jacob decides: admin-only vs an editor role (editing stays admin-only), draft/publish ("Save & Publish" still publishes immediately), pages beyond the homepage, and image hosting (uploads stay off).

## 1. Homepage inventory

| # | Section | Text in it | Editable before P3? |
|---|---------|-----------|---------------------|
| 1 | Header (`header.site-header`) | Logo, nav labels, "Plan a Visit" button | No. Site-wide template part |
| 2 | Hero (`section.hero-full`) | Eyebrow "Temple Baptist Church · Wichita", `h1` "Welcome / Home.", 3 buttons (Plan a Visit, Watch Sermons, Service Times), "Tap for sound" | No |
| 3 | Service times & location (`section.times-band`) | Eyebrow, "Sundays" / times / note, "Wednesdays" / 7:00 / note, "Find us" / address / directions link | No |
| 4 | Features (`main.home.features`) | Eyebrow "A church for your family", `h2`, sub paragraph, feature photo, 4 cards | Cards and photo yes (P2). Eyebrow, heading and sub no |
| 5 | App CTA band (`section.dark-band`) | Eyebrow "Already part of TBC?", `h2`, paragraph, "Open Church App" button | No |
| 6 | First Sunday steps (`main.home.steps`) | Eyebrow "New here?", `h2`, 4 cards, "Plan a Visit" and "Contact Us" buttons | Cards yes. Eyebrow, heading and buttons no |
| 7 | Ministry bar | 3 ministry labels and logos | No. Locked site-wide template part |
| 8 | Footer (`footer.site-footer`) | Address, phone, email, service times, quick links, copyright line | No. Locked site-wide template part |

## 2. Proposed schema additions (`schema/blocks.v1.json`)

No new block types and no new top-level keys. The existing `fields` map (slot key to plain text, at most 100 entries) already fits single text slots. P3 adds 24 optional homepage keys to `fields`:

```
main.home.heroEyebrow, main.home.heroTitleLine1, main.home.heroTitleLine2,
main.home.heroCtaVisit, main.home.heroCtaSermons, main.home.heroCtaTimes,
main.home.timesEyebrow, main.home.timesSundayTitle, main.home.timesSundayNote, main.home.timesSundayEvening,
main.home.timesWednesdayTitle, main.home.timesWednesdayNote,
main.home.timesFindTitle, main.home.timesDirections,
main.home.featuresEyebrow, main.home.featuresTitle, main.home.featuresSub,
main.home.appEyebrow, main.home.appTitle, main.home.appText, main.home.appCta,
main.home.stepsEyebrow, main.home.stepsTitle, main.home.stepsCtaVisit, main.home.stepsCtaContact
```

(That list is 25 keys because the Sunday note is split into two lines around its `<br>`.)

Rules:
- **Backward compatible.** Documents without these keys render the static text in `index.html`. Existing keys (`main.home.features`, `main.home.steps`, `main.home.featurePhoto`, and the legacy flat keys `featureNTitle`/`featureNText`/`stepNTitle`/`stepNText`/`featurePhoto`) are unchanged. `migrateLegacyHome` still produces `fields: {}`. If a legacy flat document happens to carry one of the new keys, the migration copies it into `fields`.
- **Markup stays in the HTML.** Each editable element gets `data-cms="<short key>"`, the same convention as the cards. The short key maps to `fields["main.home." + key]`. Line breaks (`<br>`) stay in the HTML, between two separate text elements, so a field can never carry markup.
- **Sanitizing.** `normalizeV1Doc` runs every known homepage text field through `sanitizeHomeText`:
  - only strings;
  - control characters and bidi overrides removed;
  - whitespace collapsed to single spaces (plain text, one line);
  - trimmed;
  - at most 300 characters;
  - an empty result removes the key, so the static default shows again.

  Other `fields` keys pass through as before. Rendering uses `textContent` only, never `innerHTML`.
- **Links are not editable.** Button labels are editable, but their `href` values are not, so no new URL path is needed. Any future link editing must go through the existing `safeUrl`.
- **Canonical facts stay locked:**
  - the big Sunday times "9:45 & 11:00";
  - Wednesday "7:00";
  - the address "11801 E Lincoln St / Wichita, KS 67207";
  - the phone "(316) 348-0260".

  The surrounding labels and notes are editable. The locked values can still be changed in code if the church changes them.

## 3. Shared header/footer text: where it would live

Site-wide text must not live in `website/home`, because that document is the homepage only. The proposal is a separate published document, `content/main_settings` (schema v1, `site: "main"`, `page: "settings"`), using `fields`:

```
main.settings.footerOrgName, main.settings.footerEmail,
main.settings.footerQuickLinksTitle, main.settings.footerCopyrightSuffix,
main.settings.headerVisitLabel,
main.settings.ministryChurchLabel, main.settings.ministryGenOneLabel, main.settings.ministryAcademyLabel
```

Only plain text labels would be editable. The layout, links, logos, structure, address, phone and service times stay locked.

The current TBC-APP rules (origin/main `dba0135`) already allow this document without a change:
- `content/{id}` accepts ids matching `^(main|app|academy|gen1)_[a-z0-9][a-z0-9_-]{0,63}$`;
- `validContentShape` checks `site_page == id`, so `main_settings` passes;
- writes are admin-only, with the version increment rule.

Optional hardening, for Security to decide, would restrict which `fields` keys `main_settings` may hold:

```diff
     match /content/{id} {
       allow get: if true;
       allow list: if isAdmin();
-      allow create: if isAdmin() && validContentCreate(id, []);
-      allow update: if isAdmin() && validContentUpdate(id, []);
+      allow create: if isAdmin() && validContentCreate(id, []) && validSettingsFields(id);
+      allow update: if isAdmin() && validContentUpdate(id, []) && validSettingsFields(id);
       allow delete: if false;
     }
+
+    // Optional: main_settings may only carry the known plain-text label keys.
+    function validSettingsFields(id) {
+      return id != 'main_settings' ||
+        request.resource.data.get('fields', {}).keys().hasOnly([
+          'main.settings.footerOrgName', 'main.settings.footerEmail',
+          'main.settings.footerQuickLinksTitle', 'main.settings.footerCopyrightSuffix',
+          'main.settings.headerVisitLabel',
+          'main.settings.ministryChurchLabel', 'main.settings.ministryGenOneLabel',
+          'main.settings.ministryAcademyLabel'
+        ]);
+    }
```

This diff is a proposal only. Nothing is deployed.

## 4. Decision for P3

P3 implements the homepage text sections only (sections 2–6 above). Header, ministry bar and footer stay plan-only, for these reasons:
- They appear on every page, but the editor exists only on the homepage. Editing site-wide text from one page needs a decision on page scope, which is still open.
- Saving them means a second document and a second write path, with its own version handling. That overlaps draft/publish (P4).
- Even though no rules change is strictly required, adding a new public document and write path deserves Security review first.
- The footer holds canonical facts (address, phone, Wednesday 7:00 PM). Which of those may ever change through the editor is a content decision for Jacob.

If approved later, the client side should sit behind a feature flag that stays off until the rules and Security review are done. Header, ministry bar and footer layout, links and logos stay locked regardless.
