# Changelog

## 2026-12-23 - Plan Your Visit band on the inner pages (branch feat/plan-visit-prominence)

- Audit: on desktop the inner pages (Events, About, Sermons, Give, Contact, Privacy) showed Plan Your Visit only as the small header pill and the footer link, and the slide-in card waits for 40% scroll or 20 s. On phones the header pill and the sticky bottom bar were already there, but nothing in the page itself pointed a first-time visitor to /visit.
- New compact band right under the page title on those six pages: navy #0D1B40 with teal #4cb8b9 edges, "First time at Temple Baptist?" in Cormorant Garamond, the approved service times (Sunday School 9:45 AM, Sunday 11:00 AM, Sunday Evening 5:00 PM, Wednesday 7:00 PM), 11801 E Lincoln St, Wichita, KS 67207, and a teal "Plan Your Visit" button with navy text (7.1:1). It sits in normal page flow, above the fold at 390 px and 1280 px, and never covers content, pops up or traps focus.
- Not added to the homepage, whose hero already leads with Plan Your Visit, or to /visit itself. The /visit content, nav label "Visit", Give link and footer Login are unchanged. No parking or door details.
- No script changes, so the CSP is unchanged.
- Layout stability: the service times are a two-column grid of nowrap items (one column under 360 px), and the page-title intro, the times and the address list Arial / Liberation Sans before system-ui as fallback. Both stop the fallback font from wrapping differently than Outfit while fonts load, so the band does not move the page. About mobile CLS went from 0.099 to 0.009 and Lighthouse performance from 98 to 100.
- Tests: new tests/plan-visit-prominence.spec.js (placement, above the fold, approved facts, 44 px target, AA contrast, keyboard focus, 640 px and 195 px zoom widths, no layout shift, no inline script).

## 2026-12-23 - Smaller hero video, no intro seek (branch perf/hero-video)

- The homepage hero loaded welcome.mp4 (1,077,904 bytes), including a 3.6 s intro and a white outro that visitors never see. The inline script sought to 3.6 s before revealing the video, which costs extra range requests and delays playback on slow connections.
- New welcome-v2.mp4 (824,931 bytes, 23% smaller): welcome.mp4 cut to 3.6 s - 20.6 s and re-encoded with H.264 High at CRF 28 (SSIM 0.991 against the original frames), with the original AAC audio kept for "Tap for sound" and the moov atom at the front. Same 1280x720 framing and poster.
- The homepage now plays welcome-v2.mp4 from the start. The inline hero script no longer seeks to 3.6 s, and it loops back to 0 at 16.9 s (the old 20.5 s loop point). Reduced-motion behaviour, muted autoplay, playsinline and the unmute button are unchanged.
- The old welcome.mp4 stays in place so cached copies of the old homepage keep working. _headers gives welcome-v2.mp4 the same 1-day cache as welcome.mp4.
- CSP: the homepage inline script changed, so its hash in script-src was replaced in _headers, src/worker.mjs and CHANGES-security-headers.md. No sources were added.
- Login modal race fix: the #openLogin click handler in js/site-content.js was registered inside loadScripts(), so when the smaller hero video let window.load finish before the async Firebase modules arrived, an early click on Login did nothing. The handler is now registered synchronously and sign-in waits for loadScripts().
- Tests: new tests/hero-video-perf.spec.js; smoke, older-readers and media-cache tests updated for the new file.

## 2026-12-23 - Smaller image delivery: WebP church photo and resized logos (branch perf/image-delivery)

- Lighthouse flagged oversized images across every page: the 1889x508 header logo, the ministry bar PNGs, and people-of-tbc.jpg (202 KB).
- Header logo: added 576w (5.7 KB) and 864w (8.2 KB) palette-optimised PNGs via srcset/sizes on all 9 pages. The original tbc-logo-clear.png stays in place.
- Ministry bar: js/ministry-bar.js now serves right-sized palette-optimised PNGs (5.4-13.5 KB vs 10.4-40.0 KB), cutting About mobile image bytes by 60%.
- Homepage feature photo: wrapped #cms-feature-photo in <picture class="feature-picture"> with a WebP source (people-of-tbc.webp, 138 KB vs 202 KB JPEG) and people-of-tbc.jpg fallback. A MutationObserver in js/site-content.js removes the WebP source whenever a custom saved photo or editor preview is set, so custom photos still render as expected.
- _headers and tests/media-cache.spec.js give the new root images the same 1-day cache.
- Tests: new tests/image-delivery.spec.js.

## 2026-12-23 — Lazy-load Firebase on the homepage (perf/lazy-firebase)

- **Firestore REST for regular visitors (`js/site-content.js`):** Regular homepage visitors now fetch `website/home` via the Firestore REST API (`firestore.googleapis.com`, already permitted by CSP `connect-src`) instead of downloading the ~176 KB modular Firebase JS SDK (`firebase-app.js`, `firebase-auth.js`, `firebase-firestore.js`) on page load. `content.json` defaults settle before the REST response applies so live data always wins cleanly.
- **On-demand Firebase for admins & login (`js/site-content.js`):** Returning signed-in sessions (detected via a `localStorage` auth hint or existing `firebase:authUser:*` / IndexedDB `firebaseLocalStorageDb` records), clicking `#openLogin`, or visiting `/#login` automatically load the modular Firebase SDK so admin session persistence, sign-in, and the homepage editor continue to work unchanged. The `#openLogin` click/hash listener is registered synchronously to avoid any startup race.
- **Tests (`tests/lazy-firebase.spec.js`):** Verifies regular visitors load 0 Firebase SDK scripts while still receiving `website/home` via REST, and that clicking Login, returning with a stored session (`localStorage` or IndexedDB), or visiting `/#login` loads the modular SDK on demand.
- **CSP:** Unchanged (no new origins or hashes).

## 2026-12-23 - theme-color on the Events and About pages (branch polish/theme-color-events-about)

- events.html and about.html were the only public pages without a theme-color meta tag, so mobile browsers used their default toolbar colour there. Both now set theme-color #4cb8b9, the same value the Sermons, Give, Contact, Privacy and 404 pages already use. No page colours changed.
- Tests: new tests/theme-color.spec.js.

## 2026-12-23 - Main nav marks the current page for screen readers (branch a11y/nav-current-page)

- The main nav already highlighted the current page visually (class active), but only through an inline script after load, and it never told assistive tech which page was current.
- The matching nav link on the Home, Visit, Events, About, Sermons, Give and Contact pages now has aria-current="page" and class="active" in the HTML itself. Screen readers announce it as the current page, and the highlight is there even before scripts run or with JavaScript off. Privacy and the 404 page mark no nav link, as before.
- No visual, CSP, script or link changes.
- Tests: new tests/nav-current-page.spec.js.

## 2026-12-23 - Login modal keyboard and dialog accessibility (branch a11y/login-modal-keyboard)

- The login modal was a plain overlay: focus stayed on the footer Login link, Escape did nothing, Enter in the fields did not submit, and screen readers were not told it was a dialog.
- The modal card is now `role="dialog"` with `aria-modal="true"`, labelled by its "Login" heading. Opening it moves focus to the Email field. Escape or Cancel closes it and returns focus to the element that opened it (the footer Login link). Enter in the Email or Password field submits the sign-in, and Tab / Shift+Tab stay inside the dialog.
- The Email and Password fields now have `autocomplete="username"` and `autocomplete="current-password"`, so password managers can fill them.
- The footer Login `#openLogin` handler, the Give link and the CSP are unchanged. No inline scripts.
- Tests: new `tests/login-modal-keyboard.spec.js`. Stubbed Firebase only.

## 2026-12-23 - Friendly sign-in error messages (branch fix/auth-friendly-errors)

- A failed sign-in in the login modal showed the raw Firebase text, such as "Firebase: Error (auth/invalid-credential).", since the move to the modular SDK. The modal now shows plain-English messages: "That email or password isn't right. Please try again." for auth/invalid-credential, auth/wrong-password, auth/user-not-found and auth/invalid-email; "Too many attempts. Please wait a few minutes and try again." for auth/too-many-requests; "Can't reach the sign-in service. Check your connection and try again." for auth/network-request-failed; "This account has been disabled. Please contact the church office." for auth/user-disabled; and "Sign-in failed. Please try again." for any other error.
- The error paragraph `#loginError` now has `role="alert"`, so screen readers announce the message. No inline scripts, and the CSP is unchanged.
- Tests: new `tests/auth-friendly-errors.spec.js`. Stubbed Firebase only.

## 2026-12-23 - Firebase Auth on the modular SDK, no apis.google.com (branch fix/auth-modular-no-apijs)

- On the homepage, the compat Firebase Auth SDK loaded `https://apis.google.com/js/api.js` for its popup/redirect helper. The CSP blocks that script, so WebKit logged a CSP error on every homepage visit. Security's ruling: keep the CSP strict and do not add apis.google.com.
- `js/site-content.js` now loads the modular Firebase SDK (`firebase-app.js`, `firebase-auth.js`, `firebase-firestore.js`) from the same `www.gstatic.com/firebasejs/10.14.1/` folder, which the CSP already allows. Auth is started with `initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })` and no popup/redirect resolver, so api.js and the auth helper iframe are never requested. No inline scripts.
- The modular and compat builds keep separate app registries, so Firestore also moved to the modular SDK on the same app as Auth. That keeps signed-in Firestore reads and writes carrying the user's credentials. The page uses the same small surface as before: sign-in with email and password, sign-out, `onAuthStateChanged`, the admin check (`getIdTokenResult` and `users/{uid}`), the `website/home` read, the photo list and the homepage save. The editor test stubs (`window.firebase.__stub`) still use the compat-shaped stub unchanged.
- Removed `https://tbc-app-60125.firebaseapp.com` from `frame-src` in `_headers`, `src/worker.mjs` and `CHANGES-security-headers.md`. Nothing else in the CSP changed.
- Tests: new `tests/auth-modular.spec.js`.

## 2026-12-23 - Editor: Save disabled until a change, full-precision crop (branch fix/editor-dirty-save-crop-precision)

- Save & Publish (`#cmsSave`) was enabled even when nothing had changed. A save with no edits still rewrote the flat `website/home` doc as a v1 doc. It is now disabled while the editor matches the loaded (or last saved) state, enabled after a real change, and disabled again when edits are reverted or undone. Clicking it while disabled does nothing.
- Dirty check: a homepage text field that is missing from the doc shows its static default from `index.html`. The comparison now fills in those defaults and ignores key order, so typing the original text back counts as reverted. The saved document itself is unchanged by this.
- Crop precision: `sanitizeCrop` in `js/blocks/editor-state.js` rounded x/y/w/h to 4 decimals, both in the flat-to-v1 conversion and on save. It now only clamps to 0..1, so a stored crop such as x 0.2845657703488372 round-trips exactly. The cropper in `js/site-content.js` also stopped rounding new crops to 4 decimals.
- Tests: new `tests/editor-dirty-save.spec.js` with fixture `tests/fixtures/website-home-flat.json` (the current flat `website/home` doc). Stubbed Firebase only.

## 2026-12-23 - Large social share image (branch seo/share-image)

- Every page (the 8 public pages and 404) set og:image and twitter:image to the 180x180 apple-touch icon, and twitter:card to `summary`, so a link shared on Facebook, iMessage, X, Slack or similar showed only a small square logo.
- New `img/og-share.jpg` (1200x630, about 83 KB): a still from the homepage welcome video (`img/hero-poster.webp`) with the existing white `tbc-logo-clear.png`, the hero headline "Welcome Home." in Cormorant Garamond and "Temple Baptist Church · Wichita, Kansas" in Outfit. No new colours.
- og:image and twitter:image now point to `/img/og-share.jpg`, with og:image:width 1200, og:image:height 630 and a descriptive og:image:alt. twitter:card is now `summary_large_image`. The apple-touch icon is still the home-screen icon.
- `/img/*` already gets the 1-day media cache from _headers, so the new image is cached the same way.
- Tests: new `tests/share-image.spec.js`.

## 2026-12-22 - Visit page overflow, menu keyboard support, sticky bar up to 860px (branch fix/visit320-menu-a11y)

- `visit.html` at 320px scrolled sideways (page 346px wide). The form and side column could not shrink below their content width, and the date and select fields set that width. `css/styles.css` now sets `min-width: 0` on the visit layout columns and the counter boxes, and `max-width: 100%` on the form fields. Under 380px the Adults and Kids counters stack, so their +/- buttons stay 44px. All 8 public pages now have no horizontal overflow at 320, 360 and 390px.
- New `js/nav-menu.js`, loaded on all 8 public pages: Escape closes the open menu and returns focus to the Menu button, and clicking or tapping outside the header closes it. Focus is not trapped, and `aria-expanded` stays in sync. Clicking a menu link works as before.
- The sticky Plan Your Visit bar now shows up to 860px instead of 760px, matching the Menu button. It keeps its other rules: it hides over the ministry bar and footer and while the homepage hero's Plan Your Visit button is on screen, and never appears on visit.html. From 761 to 860px the slide-in card keeps its desktop corner layout but sits above the bar while the bar is showing.
- Tests: new `tests/visit320-menu-a11y.spec.js`. `tests/menu-860.spec.js` now expects the sticky bar up to 860px.
- Visual baselines unchanged.


## 2026-12-22 - Menu button up to 860px (branch fix/menu-860)

- `css/styles.css`: the header now switches to the Menu button at 860px and below, instead of 760px. The header media queries that show the Menu button, hide the nav until it is opened, and set the mobile header layout and spacing moved from `max-width: 760px` to `max-width: 860px`. The desktop header gap now starts at 861px instead of 761px.
- Before, from 761 to 860px the full nav showed and wrapped onto two lines. Now that range uses the same Menu button and drop-down menu as phones. From 861px the full nav stays on one row.
- Left at 760px: the sticky Plan Your Visit bar and the slide-in card's phone layout (both still `max-width: 760px`), and the smaller `.ministry-link img` rule, which shared a media query with the Menu button and was split out. No JavaScript reads the nav breakpoint.
- Tests: new `tests/menu-860.spec.js` checks all 8 public pages at 761, 800, 840 and 860px (Menu button shown, menu opens with all 8 links and closes, no overflow), at 861px (full nav on one row, no Menu button), and that the sticky bar still shows only at 760px and below.
- Visual baselines unchanged.


## 2026-12-22 - Header nav on one line at tablet widths (branch fix/nav-nowrap)

- `css/styles.css`: from 861px wide, the header nav no longer wraps, and its links stay on one line (`white-space: nowrap`; the Plan Your Visit button already had it). Between 861 and 960px the nav gap is 0.6rem instead of 1rem, and the header gap is 0.9rem instead of 1.25rem. The homepage logo is larger, so there the nav gap is 0.45rem and the header gap 0.75rem.
- Before, "Church App" dropped to a second line on every public page from 861 to about 930px (the homepage still wrapped at 930px). Now all 8 links fit on one line from 861px on every public page, with no horizontal overflow.
- 761-860px is unchanged. The nav still shows there (the Menu button only appears at 760px and below), and a single row does not fit at those widths, so it wraps as before. The mobile menu is unchanged.
- Tests: new `tests/nav-nowrap.spec.js` checks all 8 public pages at 861, 930 and 1100px for one row, no wrapped link text, no horizontal overflow, and no overlap with the logo, the Plan Your Visit button or neighboring links.
- Visual baselines unchanged.


## 2026-12-22 - Give page note and consistent navigation (branch fix/give-nav-consistency)

- `give.html`: removed the visible developer note under the Give with Tithely button ("If your church has a specific Tithely link, we can replace this button with your exact giving page."). The button still links to `https://tithe.ly/give` until the church's own giving link is confirmed.
- "Church App" nav link (`https://tbc-app.jacobreese95.workers.dev`, after Contact): it was on sermons, give, contact and privacy, but missing from index, visit, events and about. It is now on all 8 public pages, with the same markup.
- `about.html` did not mark its current nav item. It now has the same small script as the other pages, so About is highlighted.
- Footer Quick Links were already the same on every public page.
- Tests: new `tests/nav-consistency.spec.js` loads each public page and checks that the main nav (desktop and open mobile menu) and the footer Quick Links match the shared list of link text and hrefs. It also checks that the Give note is gone and the Tithely href is unchanged, and that About is marked current.
- Visual baseline `home-desktop.png` regenerated because the homepage header now shows Church App. `home-mobile.png` is unchanged, since the mobile nav is closed in that shot.


## 2026-12-22 - Events page: collapse duplicate upcoming events (branch fix/events-dedupe)

- `js/events.js`: before sorting and taking the next 5, the Upcoming list now drops entries with the same title (trimmed), date and time, keeping the first one. A null, missing or empty time counts as the same time. This runs before the list is cut to 5, so it can still show 5 different events. Nothing is filtered by title.
- An event with no time already shows just its date, with no separator or time. A new test confirms this.
- Tests: `tests/events.spec.js` adds two tests, one for duplicate entries collapsing and one for a missing time showing the date only.


## 2026-12-22 - Events page (branch content/events-overview)

- New `events.html`: "Events | Temple Baptist Church Wichita" (matching og/twitter meta and canonical). "Upcoming" list loads the church app's public events feed (`https://tbc-app.jacobreese95.workers.dev/api/public-events`, CORS allows any origin) in the browser, sorts it by date and time, and shows the next 5 with `textContent`. After 5 seconds, or on an error or empty list, it shows the weekly schedule instead. The "Full calendar" button goes to `https://tbc-app.jacobreese95.workers.dev/events`. The page also has the weekly schedule with the address and phone, and ministry cards for Generation One, Temple Baptist Academy and the church app.
- New `js/events.js` for the Upcoming list. With JavaScript off, the weekly schedule shows.
- Main nav on every public page: "Events" added between Visit and About. The footer Quick Links on every page get an "Events" link after Plan Your Visit. `sitemap.xml` lists events.html.
- JSON-LD: `index.html` gets a schema.org Church entry (name, url, telephone, address, weekly service start times). `events.html` gets four recurring Event entries (eventSchedule, P1W) for Sunday School, Sunday Morning, Sunday Evening and Wednesday.
- The events page has no editor markers and does not load the editor content scripts, so it is not editable in the visual editor.
- Tests: new `tests/events.spec.js` stubs the feed (success in date order, markup shown as text, HTTP 500, network error, empty list, bad JSON, no answer within 5 seconds). Homepage visual baselines `home-desktop.png` and `home-mobile.png` regenerated for the new nav and footer links.


## 2026-12-22 - Plan Your Visit meta and form subject (branch polish/plan-visit-meta)

- visit.html: og:title and twitter:title changed from "Plan a Visit | Temple Baptist Church Wichita" to "Plan Your Visit | Temple Baptist Church Wichita", matching the page title. The visit form's hidden email subject changed from "Plan a Visit — Temple Baptist Church" to "Plan Your Visit — Temple Baptist Church".

## 2026-12-22 - Visual editor P3: homepage text sections (branch `feature/editor-p3`)

- Plan: `docs/editor-p3-plan.md` inventories every homepage section, proposes the schema approach, and covers shared header/footer text, including a proposed optional rules hardening. Nothing is deployed.
- `index.html`: 25 plain-text homepage elements are marked with `data-cms`: hero eyebrow, title lines and button labels; service times labels and notes; features intro; church app band; first Sunday intro and buttons. Line breaks stay in the HTML. The big service times, the address, button links, header, ministry bar and footer are not marked.
- `js/blocks/editor-state.js`: adds `HOME_TEXT_FIELDS` and `sanitizeHomeText` (plain single-line text, control and bidi characters removed, max 300 characters). `normalizeV1Doc` and session `setField` sanitize the `fields["main.home.<key>"]` values; an empty value removes the key so the static default shows.
- `js/blocks/migrate.js`: legacy flat documents that carry homepage text keys copy them into `fields`; otherwise `fields` stays empty as before.
- `js/site-content.js`: saved homepage text is applied with `textContent`. Admins can edit it inline (click, then type; Enter finishes). A label inside a link does not navigate while editing.
- `js/blocks/editor-ui.js`: new "Page text" section in the panel, grouped by section, with undo/redo. Saved to the same `website/home` document by "Save & Publish".
- Header, ministry bar and footer text: plan only. They stay locked site-wide template parts.
- Merged `origin/main` `5f5835e` (navy ministry bar, full-bleed hero, hero start and loop fixes, Statement of Faith, Plan Your Visit prompt and copy). Conflicts in `CHANGELOG.md`, `css/styles.css` and `index.html` resolved by keeping both sides. In `index.html`, main's hero markup and the renamed "Plan Your Visit" button labels are kept, with the P3 `data-cms` spans inside them; the panel labels for `heroCtaVisit` and `stepsCtaVisit` now say "Plan Your Visit".
- Tests: 5 unit tests and 4 Playwright tests for P3.

## 2026-12-22 - Plan Your Visit copy (branch polish/plan-visit-copy)

- visit.html: the H1 and the page title now say "Plan Your Visit" (title: "Plan Your Visit | Temple Baptist Church Wichita") to match the renamed buttons and links. The nav item stays "Visit".
- Slide-in card (js/plan-visit.js): copy changed from "Plan your visit: service times, what to expect, where to park." to "Plan your visit: service times, what to expect, and more." until parking and door details are available.
- Tests: tests/plan-visit.spec.js checks the new card copy; tests/smoke.spec.js expects the new visit.html title.


## 2026-12-22 - Plan Your Visit prompt (branch ux/plan-visit)

- Entry points consolidated. Every Plan Your Visit link already pointed to visit.html, but the labels said "Plan a Visit". They now all say "Plan Your Visit": the header button on every page, the homepage hero primary button (keeps its arrow), the homepage button under "Here's what your first Sunday looks like.", and the footer Quick Links on every page. The main nav item stays "Visit" (short nav label), and the visit page h1 and title stay "Plan a Visit".
- Header button: still the existing #4f7394 pill, now with a 2px white ring so it stands out on every header, including the transparent homepage header. On visit.html it shows as the current page (white fill, #4f7394 ring, #3d5a75 text, aria-current="page"). It fits at 320, 360 and 390px next to the logo and the 44px Menu button.
- New js/plan-visit.js (loaded with defer after js/ministry-bar.js on all public pages):
  - Mobile (760px and below): a sticky bottom bar with one "Plan Your Visit" button, on every public page except visit.html. It slides away while the ministry bar or footer is on screen, and on the homepage while the hero's own "Plan Your Visit" button is on screen, so it never covers the buttons of the full-viewport hero (IntersectionObserver), and the ministry bar (the last element) gets extra bottom padding on those pages so the bar never covers the end of the content. Not shown on desktop, where the header button is always visible.
  - Slide-in card: bottom-right on desktop, a bottom sheet on phones, sitting above the sticky bar while that bar is showing. Appears after 40% of the page is scrolled or 20 seconds, whichever comes first. Copy: "First time at Temple Baptist?" / "Plan your visit: service times, what to expect, where to park." Buttons: "Plan My Visit" (visit.html), "No thanks", and a close button.
  - Shown once per visit (sessionStorage). After "No thanks", the close button, Esc, or "Plan My Visit" it stays hidden for 14 days (localStorage timestamp). Every storage access is in try/catch. Never shown on visit.html. ?pv=off turns it off for tests and previews.
  - Accessibility: non-modal role="region" with aria-live="polite", no focus trap, focus is not moved when it appears, Esc closes it, and if focus was inside it, focus returns to where it was. 44px targets, visible focus rings. No slide animation with prefers-reduced-motion: reduce.
  - No layout shift: the bar and card are position: fixed and injected by script after load; the header button is in the static HTML.
- Tests: tests/plan-visit.spec.js (Playwright: trigger by time and scroll, dismiss, 14-day suppression and expiry, Esc, close button, once per session, not on visit.html, blocked storage, ?pv=off, sticky bar hiding over the ministry bar and footer, header fit at 320/360/390, consistent labels) and tests/plan-visit.test.mjs (unit checks), added to npm test. tests/visual.spec.js suppresses the card through localStorage so the baselines cannot pick it up.
- Home visual baselines (home-desktop.png, home-mobile.png) updated for the intended changes: the renamed header button with its white ring, the renamed hero and lower buttons, the renamed footer link, and the mobile sticky bar.

## 2026-12-22 - Statement of Faith: the 7 original doctrines now use the live site's exact wording (branch `content/sof-verbatim-7`)

- About page (`about.html`), Statement of Faith: replaced the 7 original doctrines (The Bible; God the Father; God the Son — Jesus Christ; God the Holy Spirit; Salvation; The Church; Last Things) with the live site's exact wording and verse lines from https://www.tbcwichita.com/about/our-beliefs--7. "God the Son — Jesus Christ" is now "God the Son Jesus Christ" and "Last Things" is now "The End Times". Verse lines match the live site exactly, quirks included (for example "Psalm 156"); verses the live site doesn't list (Psalm 12:6-7, Isaiah 7:14, Acts 1:9-11) are gone. Same accordion markup, with the lead line and body paragraphs as separate `<p>` elements. All 15 doctrines now match the live site verbatim, in its order.


## 2026-12-22 - Statement of Faith completed from the live church site (branch `content/statement-of-faith`)

- About page (`about.html`), Statement of Faith: added the 8 doctrines from the "Our Beliefs" page of the current live church site (https://www.tbcwichita.com/about/our-beliefs--7, linked from /about) that were missing: Satan; Creation; Fall of Mankind; Atonement for Sin; Of Justification; Resurrection of Jesus; Tithes, Offerings Spiritual Gifts; Marriage and Family. The accordion now has 15 doctrines, in the old site's order.
- Each added doctrine uses the existing accordion markup (`<details><summary>…</summary>` inside `.doctrine`), the old site's heading and wording verbatim (its lead line and body paragraphs as separate `<p>` elements), and the old site's scripture references as written, joined with " · " in a `<p class="verses">` line.
- The 7 existing doctrines (The Bible; God the Father; God the Son — Jesus Christ; God the Holy Spirit; Salvation; The Church; Last Things) are unchanged.
- The about page beliefs are static HTML; they are not editor-driven (about.html has no `data-cms` keys and does not load `site-content.js`).

## 2026-12-22 - fix/hero-loop-end

- `index.html`: the homepage hero video now loops back to `START_OFFSET` (3.6s) at `LOOP_END = 20.5s`, before the white outro card (last content frame 21.000s, first pure-white frame 21.033s), so the white card never shows. Checked per presented frame with `requestVideoFrameCallback` where supported, with `timeupdate` as the fallback; `ended` also seeks back to 3.6s and replays. If the video is shorter than expected, the loop point is capped at `duration - 0.05s`.

## 2026-12-22 - ux/hero-fullbleed

- `css/styles.css`, `index.html`: rebuilt the homepage hero (`.hero-full`) to match Victory Baptist Church's full-bleed pattern across all viewports (1280, 860, 800, 390): `min-height: 100svh; height: 100dvh` (with `100vh` fallback), `object-fit: cover` full-bleed background video over an always-present `fetchpriority="high"` poster (`img/hero-poster.webp`) with `START_OFFSET = 3.6s` and `.hero-video-seeking` no-white-flash reveal.
- iOS/Android autoplay reliability: explicitly sets `video.muted = true`, `video.defaultMuted = true`, `video.playsInline = true`, and `playsinline`/`webkit-playsinline` attributes in JS.
- Contrast & scrim: two-layer scrim (`.hero-shade` vertical gradient + `.hero-copy::before` radial scrim, plus darkened `.site-header.overlay` top gradient and `.hero-actions .btn-ghost` tint) keeps white overlay copy, eyebrow (`#f0f2f5`), ghost buttons, and header nav >= 4.5:1 even against the brightest frames of `welcome.mp4`.
- `prefers-reduced-motion: reduce` hides the video and sound button and shows the static poster only; `preload="metadata"` on the hero video and `loading="lazy"` on below-the-fold images preserved.
- Updated `tests/__screenshots__/visual.spec.js/home-mobile.png` for the intentional mobile full-bleed hero change (`home-desktop.png` passed unchanged).

## 2026-12-22 - fix/hero-video-start

- `index.html`: start `welcome.mp4` at `3.6s` (the first non-white frame and an exact H.264 keyframe, past the white "One word that describes" intro) by setting `video.currentTime = 3.6` on init (when metadata is already loaded), `loadedmetadata`, `play`, `playing`, `timeupdate` (including loop wraparound), and `ended`. Keeps `preload="metadata"`, reduced-motion poster behaviour, and "Tap for sound" unchanged.
- No white flash on initial load: `video#heroVideo` starts with `.hero-video-seeking` (`opacity: 0`) over `img/hero-poster.webp` (1280x720 dark indoor frame) until the seek to `3.6s` lands (`seeked`/`timeupdate`/`playing` with `readyState >= 2` and `currentTime >= 3.55`, plus a 2.5s fallback so it never stays hidden). Merged `origin/main` (`ce6d96b`).

## 2026-12-22 - ux/bar-navy

- Ministry bar labels (`js/ministry-bar.js`): changed from white (3.31:1 on #7a8fac) to navy #0D1B40 (5.09:1), bold, uppercase, letter-spacing .04em, 15.2px (14px at 860px wide and below). The bar and logo box background stays #7a8fac; boxes, sizes and white silhouettes are unchanged. Hover underlines the link (3px offset, 2px thickness). Keyboard focus shows a 2px white outline with 2px offset and 4px radius. Scoped to `.ministry-bar a` (and `.ministry-bar a .label`), so other `.label` elements are not affected.
- Footer links checked: links #8cc0ec 5.36:1, bottom text #a9b6c9 5.05:1, body text #dcdcdc 7.56:1, headings #fff 10.37:1, all on #404040. All pass 4.5:1, so no footer colour changed.

## 2026-12-22 - Visual editor P2: merge main a52ec2c, Design follow-ups, deploy exclusions (branch `feature/editor-p2`)

- Merged `origin/main` `a52ec2c` (includes content/home-numbering, PR #18). Conflicts in `CHANGELOG.md`, `js/blocks/render.js` and `js/site-content.js` resolved by keeping both sides' entries and the editor's mixed-block/layout rendering, with main's plain numbering and no seal.
- Editor: the editor no longer adds the TBA seal or pads numbers. Removed `SCHOOL_SEAL`, `pad2` and the seal insertion from `render.js` (keeps `includeHidden`, mixed block types and card images); removed `addSchoolSeal()` and the `schoolSeal` option from `site-content.js`; the editor's `renumber()` and fallback renderer write plain 1-4; `editor-ui.js` no longer passes `schoolSeal`.
- Design: the editor login button `#loginGo` uses #4f7394 with white text (about 5.0:1) instead of #7bafdd (2.33:1). At 900px and below, `.edit-bar` buttons have `min-height: 44px`. Playwright checks added for both.
- Deploy: added `.assetsignore` at the repo root (the deploy root) excluding `backups/`, `tests/`, `node_modules/`, `.git/`, `.github/`, `scripts/`, `schema/`, `docs/`, `CHANGELOG.md`, `README.md`, `TESTING.md`, package files and test configs. The L-3 backup remains on the box only, at `/workspace/tbc-main-site/backups/website-home_2026-12-22.json`.
- Home visual baselines are main's regenerated ones from content/home-numbering.

## 2026-12-22 - Visual editor P2: merge main e65a0a2, backup kept on the box only (branch `feature/editor-p2`)

- Merged `origin/main` `e65a0a2` (fix/img-refallback PR #16, fix/bar-860 PR #17). Conflicts in `CHANGELOG.md` and `tests/blocks.test.mjs` resolved by keeping both sides; `render.js` keeps main's re-fallback logic.
- Removed `backups/website-home_2026-12-22.json` from the repo (`git rm`); the L-3 backup is kept on the box only. `backups/` added to `.gitignore`.

## 2026-12-22 - Visual editor P2 review fixes (branch `feature/editor-p2`)

- Merged `origin/main` `e213f7b` (Academy link, accessibility, QA per-run test port). The merge commit had left conflict markers in `CHANGELOG.md` and `css/styles.css`; both sides are kept and the markers removed.
- Design 1: picker thumbnails use `object-fit: contain` with 10px padding; logo tiles use a #4a5a72 background with white captions.
- Design 2: Save & Publish, Add photo and Crop Apply use #4f7394; `.photo-picker p` is #516077; disabled toolbar buttons use #c9d0da on #525252 (5.0:1) instead of opacity .45. Design's example #b8c0cc on #525252 measured 4.26:1, so a slightly lighter text was used.
- Design 3: at 900px and below, `.tbc-panel-body` has `padding-bottom: 8.5rem`, so the toolbar no longer covers the bottom of the panel.
- Design 4: at 900px and below, the panel Close button, swatches, Up/Down/Hide/Remove and block list items (plus tabs and panel buttons) are at least 44x44px.
- Design 5: editor controls get a 3px #8845a5 `:focus-visible` outline with a 2px offset; toolbar controls get a white outline.
- Design 6: Save is labelled "Save & Publish"; the panel ends with "Ministry bar & footer are locked site-wide template parts."; the "Add a new photo" button is removed while uploads are off (the note stays).
- Security L-1: `text` block marks keep only bold, italic and link; start/end must be integers with 0 <= start < end <= text length; link marks whose href fails `safeUrl` are dropped; extra keys are dropped.
- Security L-2: blocks whose type is not allowed in the slot are dropped, except locked `templatePart` blocks; block ids must match `^[A-Za-z0-9._-]{1,64}$`, otherwise a fresh id is generated (duplicates too). `sanitize.js` exports `isValidBlockId` and `isKnownBlockType`.
- Security L-3: read-only export of the live `website/home` doc saved on the box only at `/workspace/tbc-main-site/backups/website-home_2026-12-22.json` (Firestore REST format), not in this public repo. No Firestore writes.
- Tests: unit tests for L-1 and L-2; Playwright checks for contrast, 44px targets, toolbar overlap, focus ring, hidden upload button and the new labels.

## 2026-12-22 - Visual editor Phase P2 (branch `feature/editor-p2`)

### Added
- `js/blocks/editor-state.js`: pure editor session state, slot rules (`main.home.features`, `main.home.steps`), schema-validated block factory, style/layout sanitizers, locked-block & `templatePart` guards, local site image/logo catalog, and in-session undo/redo with dirty tracking.
- `js/blocks/editor-ui.js`: admin-only editor toolbar (`role="toolbar"`), collapsible block inspector side panel (`role="complementary"`), drag-to-reorder and keyboard reorder (`Alt+ArrowUp/Down`), local/hosted image & logo picker (with uploads disabled and the note "Photo uploads are turned off until image hosting is set up."), and `beforeunload` dirty-state warning. Built with `createElement`/`textContent` only (no `innerHTML`).
- `tests/editor.spec.js`: Playwright tests with stubbed Firebase verifying non-admins see no editor UI and admins can add, edit, style, reorder, pick local logos, undo/redo, and save a schema-v1 document to `website/home`.
- `tests/blocks.test.mjs`: unit tests for P2 session state, slot type allowlists, locked blocks & `templatePart` guards, TBA seal lock, style/layout token sanitization, and mixed-block slot rendering.

### Changed
- `js/blocks/render.js`: `renderFeatureCards()` now supports mixed schema-allowed block types inside homepage slots, `includeHidden` for editor mode, and `applySlotLayout()` for validated `cols`/`align`/`spacing`/`bg` tokens while keeping default public slots identical to the visual baselines.
- `js/site-content.js`: preserves full v1 documents in `apply()`, wires the admin-only P2 editor UI inside `enableEditing()`, keeps the 15s save timeout from `fix/save-timeout`, and saves normalized v1 documents to `website/home` without `updatedBy`.
- `index.html` and `css/styles.css`: load `editor-state.js` and `editor-ui.js` before `site-content.js`; add styles for v1 block types and the admin-only editor panel/toolbar without altering public page styles.

## 2026-12-22 - fix/mobile-header

- `css/styles.css`: added a `@media (max-width: 380px)` header rule that adds 12px horizontal padding on `.header-inner`, reduces `.brand-logo` to 36px tall (`max-width: min(132px, 38vw)`), and tightens `.header-actions` gap and button horizontal padding while keeping `min-height: 44px` on both "Plan a Visit" and "Menu". Prevents the Temple logo from clipping at the left edge and crowding the header buttons at 320–380px without affecting 390px or desktop baselines.

## 2026-12-22 - content/home-numbering

- `index.html`: in "We would love to get to know you." the Temple Baptist Academy seal (`img.school-seal` on the "Christian School" card) is removed, and the card numbers in that section and in "Here's what your first Sunday looks like." change from 01, 02, 03, 04 to 1, 2, 3, 4. The `data-cms` keys `feature1-4Title/Text` and `step1-4Title/Text` are unchanged. The seal had no `data-cms` key. The feature photo (`#cms-feature-photo`, `featurePhoto` / `featureCrop`) is a different image and is untouched.
- `js/blocks/render.js` `renderFeatureCards`: numbers are plain (`String(index + 1)` instead of `pad2`); the seal is no longer inserted. `options.schoolSeal` is still accepted but ignored, so older callers (for example the editor branch) keep working.
- `js/site-content.js`: the no-blocks fallback renderer and the editor `renumber()` now write plain numbers; the `addSchoolSeal()` helper and the `schoolSeal` option are removed, so saved Firestore `features` / `steps` arrays also render without the seal.
- `css/styles.css`: removed the now-unused `.feature-card .school-seal` rule.
- `tests/blocks.test.mjs`: renderer test now expects plain numbers and no seal (still passes `schoolSeal: true` to prove it is ignored). `schema/README.md` updated.
- Visual baselines `tests/__screenshots__/visual.spec.js/home-desktop.png` and `home-mobile.png` regenerated. Checked: content above the first section is pixel-identical, everything below the "first Sunday" section is identical shifted up 140px, and the changes in between are only the seal, the numbers, and the resulting reflow/photo crop.

## 2026-12-22 - fix/bar-860

- Ministry bar: logo boxes switch to 180x60 at 860px and below (was 760px), keeping the 2.5rem gap down to 761px, so the three logos stay on one row between 761 and 860px (Design measured a wrap at 761-831px). At 760px and below nothing changes. `docs/ministry-bar.md` updated to match the live code (labels 1.2rem bold).

## 2026-12-22 - fix/img-refallback

- `js/blocks/render.js` `attachImageFallback`: falls back whenever the image fails and its src is not already the fallback, so a later direct `src` change to another broken URL falls back again (before, the one-time `data-fallback-applied` flag blocked it). If the fallback image itself fails, it stops, so there is no loop. New unit test.

## Unreleased - Hero media performance (`perf/hero-media`)
- `welcome.mp4`: re-encoded with ffmpeg to H.264 1280x720, CRF 28, preset slow, `+faststart`. Same 25.6 s length, and the AAC audio track is kept because the hero has a "Tap for sound" button. Size went from about 5.25 MB to about 1.08 MB (SSIM about 0.983 against the original).
- New poster frame `img/hero-poster.webp` (1280x720, about 42 KB), taken at 6 s into the video. It replaces `tbc-logo-clear.png` as the video `poster`. The video now has `preload="metadata"`, `muted`, `playsinline`, and width/height.
- Reduced motion: when `prefers-reduced-motion: reduce` is set, the video source is skipped (`media="(prefers-reduced-motion: no-preference)"` on `<source>`), the video is hidden, the "Tap for sound" button is hidden, and a still poster image (`.hero-poster`) is shown instead. The inline hero script in `index.html` does the same as a fallback. The video itself is kept.
- `people-of-tbc.jpg`: resized from 1600x900 (about 282 KB) to 1200x676 (about 202 KB). The filename is unchanged because `content.json` and the homepage editor refer to it. It now has `loading="lazy"`, `decoding="async"`, and width/height.
- Brand logo images on every page now have width/height (1889x508). The ministry bar logos in `js/ministry-bar.js` now have `loading="lazy"` and `decoding="async"` (they already had width/height).
- `css/styles.css`: added the `.hero-poster` rules and the phone hero layout described below.
- Mobile hero (design audit item 1): at 767px wide and below the hero was a 2.4:1 strip about 163px tall on a 390px phone, which clipped "Welcome Home." and let the logo in the video cover the buttons. On phones the video now shows at its full 16:9 shape, and the eyebrow, headline, and both buttons sit in a charcoal band directly under the video. The "Tap for sound" button stays at the bottom-right corner of the video. The poster image follows the same layout. Desktop and tablet hero layout is unchanged.
- Feature photo fallback: main (PR #8) now falls back to the local `people-of-tbc.jpg` when the saved feature photo fails to load, through `attachImageFallback()` in `js/blocks/render.js`, called from `js/site-content.js`. It covers images that already failed, clears the crop styling, and stays attached for photos set later. That covers what this branch's `js/img-fallback.js` and `data-fallback-src` did, so after merging main 08d87d6 both were removed as duplicates. `js/site-content.js` is unchanged by this branch.

## Unreleased - Type scale, spacing, icons and metadata (`polish/type-spacing-meta`)
- Fonts: Cormorant Garamond (600, 700) and Outfit now load on every page. Before, only index.html and visit.html loaded them, so the other pages fell back to system fonts. Outfit is loaded as a variable range 400..700, so the 650 weight used by buttons and labels renders as designed. The "+"/"-" doctrine marker used font-weight 800, which is heavier than any loaded weight; unchanged visually beyond what the browser picks.
- `css/styles.css`: added type scale tokens (`--text-xs` ... `--display-size`) and spacing tokens (`--space-3xs` ... `--space-2xl`, including 16/32/64 px for sm/lg/2xl, plus `--section-y`). The heading, body, eyebrow, section padding, page hero and grid gap rules now read from these tokens. Token values equal the sizes already in use, so the look stays the same.
- Favicon made from the square "T" mark in `tbc-logo.png`, drawn in white on the slate #7a8fac (the source logo is white and would disappear on a light browser tab): `favicon.ico` (16, 32 and 48 px), `img/icons/favicon-32.png`, and `img/icons/apple-touch-icon.png` (180 px). Linked from every page except admin.html.
- Every page except admin.html now has a meta description (rewritten to mention service times and address where useful), a canonical link, Open Graph tags (type, site name, title, description, url, image, locale) and Twitter card tags. The share image is the 180 px icon.
- New `sitemap.xml` and `robots.txt` using https://tbc-website.jacobreese95.workers.dev/ as the base URL. This will change when the main domain moves in July 2027. robots.txt disallows admin.html.
- Ministry bar (`js/ministry-bar.js`) now loads on every page. Before, only index.html and about.html had it.
- About page: the footer now has the full three-column footer (address and phone, service times, quick links) like the other pages, instead of only the copyright line.

## Unreleased - Navigation and Plan a Visit (`ux/nav-plan-visit`)
- Header "Plan a Visit" button on every page, linking to visit.html. It sits in a new `.header-actions` group next to the Menu button, outside the collapsible nav, so it stays visible on phones even when the menu is closed. Before, the header button was inside the nav (hidden behind Menu on phones) and said "Plan Your Visit" on index, visit and about, or "Church App" on sermons, give, contact and privacy.
- The "Church App" header link on sermons, give, contact and privacy is kept as a normal nav link (`.nav-app`), so no existing nav link is lost. All other nav links are unchanged.
- Mobile menu (760px and below): opens as a full-width panel with one row per link, each row at least 48px tall with dividers, on a solid background (near-black on the home page, white elsewhere). The Menu button and the Plan a Visit button are at least 44x44. On a 390px phone the header logo is capped at 170px wide so the logo, Plan a Visit and Menu fit on one line.
- Menu button now has `aria-controls="mainNav"` and updates `aria-expanded`; the nav has `aria-label="Main"`.
- Hero buttons: primary "Plan a Visit" (visit.html), then secondary "Watch Sermons" (sermons.html) and "Service Times" (#service-times). The old secondary button was "I'm New" (about.html). The service times band on the homepage now has `id="service-times"`. The lower "Plan Your Visit" button is renamed "Plan a Visit".
- Note: the header button keeps the existing colours on this branch. Its contrast fix (`.nav a.btn`) is on `a11y/contrast-focus`.

## Unreleased - Accessibility: contrast, focus, skip link (`a11y/contrast-focus`)
- Contrast (WCAG AA). axe-core found 20 rule violations and 242 failing elements across the 7 pages at 1280px and 390px before; after this branch it finds 0.
  - Muted text: `--muted` changed from #7a8fac to #516077. #55657d was suggested, but it is only 4.32:1 on the #dcdcdc page background, so a slightly darker slate of the same hue is used (4.66:1 on #dcdcdc, 6.4:1 on white). #7a8fac is kept for the ministry bar background and decorative borders.
  - Text links: `--link` #45627c (the brand blue darkened; 4.65:1 on #dcdcdc, 6.4:1 on white). Links in the charcoal footer use `--link-on-dark` #8cc0ec. Links inside paragraphs are underlined so they are not told apart by colour alone.
  - Primary buttons: fill changed from #7bafdd to `--blue-strong` #4f7394 so white text reaches 5.0:1 (white on #7bafdd is 2.33:1). This includes the visit form stepper buttons, which are also enlarged to 44x44.
  - Teal small text (verses, step numbers) uses `--teal-text` #2b6768.
  - The small footer "Login" link no longer uses 70% opacity.
  - Ministry bar labels: white on #7a8fac is 3.3:1, which passes only for large text. The labels are now bold 1.2rem (19.2px) on desktop and mobile, which counts as large text (3:1). The bar background is unchanged.
- Header button: new `.nav a.btn` rule restores the button padding and weight and sets white text on #4f7394. Before, `.nav a` overrode the button, giving 2.33:1 on the home page and small padding.
- Same navigation on every page: the link to sermons.html says "Sermons" everywhere (it said "Watch" on index and visit), and the header button is "Plan a Visit" linking to visit.html on every page (sermons, give, contact and privacy had a "Church App" button there). The church app links in the homepage band and on the Sermons page are unchanged.
- Keyboard: visible `:focus-visible` outline (3px plum, white on dark backgrounds), and a "Skip to content" link on every page that jumps to `<main id="main">`.
- Labels and landmarks: the Menu button has `aria-controls="mainNav"` and updates `aria-expanded`; the main nav has `aria-label="Main"`; the hero sound button has `aria-pressed`; the visit form +/- buttons have labels ("More adults", etc.); the hidden honeypot field is removed from the tab order and hidden from screen readers.
- Ministry bar logo images have `alt=""` because the visible label under each logo already names it (fixes axe image-redundant-alt).
- Contact page: the Address, Phone and Email card headings changed from h3 to h2 (styled the same) to fix heading order.

- Follow-up after Design review: the `.nav a.btn` rule uses font-weight 600 (a loaded Outfit weight) instead of 650. The ministry bar Academy link in `js/ministry-bar.js` now goes to https://tbc-academy.jacobreese95.workers.dev (HTTP 200) instead of htmlpreview.github.io, the same change as `fix/academy-link`, so either branch can merge first.
## Unreleased - Academy link and ministry bar (`fix/academy-link`)
- `js/ministry-bar.js`: the Academy link now goes to https://tbc-academy.jacobreese95.workers.dev (checked: returns HTTP 200) instead of the htmlpreview.github.io preview.
- `js/ministry-bar.js`: the three bar logo images now have `alt=""`. Each link already shows a visible label (Church, Generation One, Academy), so the images are decorative and screen readers no longer read the name twice.
- `js/ministry-bar.js`: the TBA eagle in the bar is now 100% of the box height (80px desktop, 60px mobile, `object-fit: contain`) instead of 90%.
- Label colour and bar style are unchanged, pending Jacob's choice of label contrast treatment.
- New `docs/ministry-bar.md`: the canonical ministry bar markup and CSS for the other TBC sites to copy.
## 2026-12-22 - fix/save-timeout

- Homepage editor save gives up after 15s and shows "Not saved – connection timed out" instead of staying on "Saving..." forever. The changes stay on the page so the admin can retry.

## 2026-12-22 - Crop hardening (branch `feature/visual-editor`)

- `js/site-content.js` `applyFeatureCrop` and the editor's `applyCrop` now share `cropPosition()`: Number() + isFinite, values clamped to 0..1 (same rule as `js/blocks/render.js`, which now also clamps).

## 2026-12-22 - Renderer security review fixes (branch `feature/visual-editor`)

- R-1 `js/site-content.js`: the crop tool no longer saves a `data:` URL from `canvas.toDataURL()`. Cropping a hosted photo saves the photo's original URL plus the normalized crop `{x, y, w, h}` (0-1). Uploading a new local file is disabled; the picker shows a disabled "Add a new photo" button and the note "Photo uploads are turned off until image hosting is set up." Save drops any `data:`/`blob:`/unsafe `featurePhoto` (and its crop). TODO left to upload to Firebase Storage or Cloudflare R2 once Jacob decides.
- R-2 `js/blocks/sanitize.js`, `js/blocks/render.js`: fallback images use `safeFallbackImageSrc()`, which accepts only relative paths on this site or https on `firebasestorage.googleapis.com`.
- Editor photo assignments go through the safe image URL check (`usePhoto`, picker thumbnails, `prepareAndCrop`) before being set or saved. If `js/blocks/` fails to load, `safeImage()` accepts only relative paths.
- `js/blocks/render.js`: header comment now describes the current URL policy (no `data:` images, no `http:`).
- `js/blocks/render.js`: embed iframes get `sandbox="allow-scripts allow-same-origin allow-presentation"` (plus the existing `referrerpolicy` and `loading="lazy"`).
- `tests/blocks.test.mjs`: tests for R-1, R-2, embed sandbox, and the updated comment.

## 2026-12-22 - Visual editor Phase 1 (branch `feature/visual-editor`)

### Added
- `schema/blocks.v1.json` and `schema/README.md`: the shared page-document schema for the main site and the church app, using the page-doc shape the TBC-APP content rules accept: `schemaVersion`, `site`, `page`, `version`, `updatedAt`, `updatedBy`, `fields`, `images`, `lists`, `layout` (drafts may add `baseVersion`). No top-level `regions`.
  - `site` is one of `main`, `app`, `academy`, `gen1`; the homepage document id is `main_home`. Slot keys look like `main.home.features`, `main.home.steps`, `main.home.featurePhoto`.
  - Block types: heading, text, image, logo, button, card, cardGrid, serviceTime, tile, divider, spacer, embed, templatePart. Blocks carry `order`, `hidden`, `locked` and optional `style`.
  - Per-site palette tokens (main/app brand palette with teal #4cb8b9; academy `academyTeal` #004c54; gen1 `gen1Navy` #0D1B40 and `gen1Cyan` #1EC4E8). Spacing sm/md/lg = 16/32/64px. Heading levels tied to the type scale. Button variant `ghost`. Logo `size` and `treatment` (white | original), with the TBA seal always original. `templatePart` (ministryBar, footer) must be `locked: true`. `fallbackImage` on image blocks and image slots.
  - Storage paths documented: `content/{site}_{page}` (published, public read), `contentDrafts/{site}_{page}` (admin only), `contentHistory/{site}_{page}/versions/{v}` (append-only); every published write increments `version` by exactly 1. Published docs carry no `updatedBy`. The publishing plan (draft deleted in the publish batch; later a Worker that verifies the ID token and admin, caps at 64 KB and deep-validates) is documented, not built.
- `js/blocks/sanitize.js`, `migrate.js`, `render.js`, `load.js`: shared, copy-pasteable modules (plain `window.TBCBlocks` global, CommonJS in Node).
  - Renderer builds DOM with `createElement`/`textContent` only.
  - URLs are parsed with `new URL()`. Links: https, relative, mailto, tel. Images: relative, or https on the site's own origin, `firebasestorage.googleapis.com`, or hosts added with `configureImageHosts()` (future R2 host). `data:` and `http:` are rejected.
  - Layout tokens are checked against `^[a-z0-9_-]{1,40}$`; `cssEscape()` wraps `CSS.escape`.
  - `migrateLegacyHome()` converts the flat `website/home` / `content.json` keys to v1; `legacyFromV1()` converts back. `loadContent(id)` tries `/api/content/{id}`, then an optional legacy source, then `content.json`.
- `tests/blocks.test.mjs` (`npm run test:blocks`, also run by `npm test`): schema validation of migrated `content.json`, XSS payloads, `javascript:` links, disallowed image hosts, layout tokens and CSS.escape, edit-key mapping, image fallback, and no-innerHTML checks.

### Changed
- `js/site-content.js`:
  - Feature and steps card groups render through `js/blocks/`, keeping the same markup, numbering and TBA seal. Saved `features[]`/`steps[]` arrays are still read from `website/home`, and Save still writes the same legacy shape to `website/home` with the same "Saving..." / "Saved" / "Not saved..." status.
  - All `innerHTML` removed; editor UI, dialogs and the photo picker are built with DOM methods, and picker photo URLs and captions are no longer inserted as HTML.
  - The personal copy `users/{uid}.websiteHome` is no longer read or written.
  - Edit mode is admin-only: custom claim `admin == true`, or `users/{uid}.role == 'admin'` and `approved == true` (same as `isAdmin()` in TBC-APP rules).
  - `data-edit-key` is accepted as well as `data-cms`; both map to the same key.
  - The feature photo falls back to the local `people-of-tbc.jpg`, without the saved crop, if the saved photo fails to load. The saved Firebase Storage URL currently returns HTTP 402 (project billing account closed).
- `index.html`: loads the four `js/blocks/` scripts before `js/site-content.js`.

## 2026-12-22 — fix/drop-websitehome
- Homepage editor no longer reads or writes the per-user `users/{uid}.websiteHome` copy. The shared `website/home` doc is the only source, so admin saves no longer show "Not saved" now that the deployed Firestore rules deny per-user copies.

## 2026-12-21 - Homepage editor save status
- `js/site-content.js`: the editor now shows "Saved" only when every Firestore write succeeds (shared homepage `website/home` and, when signed in, the user's personal copy). If any write fails it shows "Not saved" naming which write failed and the error code, and logs details to the console. Previously it showed "Saved" if either write succeeded.

## Unreleased

### Changed
- Shared ministry bar standard (design bot, Dec 21, 2026), branch `feature/ministry-bar-standard`.
  - `js/ministry-bar.js`: each logo now sits in a 240x80 box on desktop and a 180x60 box at 760px wide and below, with `object-fit: contain`, on the #7a8fac background, and the label below. Before, the logos were drawn in 220x220 px squares.
  - Logos are now local, trimmed files in `img/logo/`: `tbc-wordmark-160.png` / `tbc-wordmark-320.png` and `gen-one-logo-160.png` / `gen-one-logo-320.png` (1x/2x via `srcset`), plus `tba-eagle-256.png`. The Church logo was the untrimmed 2000x2000 `tbc-logo.png`, and the Generation One logo was hotlinked from `raw.githubusercontent.com`. The bar no longer loads any external logo.
  - The Church wordmark and the TBA eagle are shown at about 64px artwork height on desktop (about 48px on mobile). The eagle is drawn at 90% of the box height. Generation One is drawn at 94% of its fitted size, which brings it to about 64px too.
  - All three logos are white silhouettes (`filter: brightness(0) invert(1)`). The TBA seal on the homepage "Christian School" card has no filter and keeps its colours.
  - Labels (Church, Generation One, Academy) and link targets are unchanged. The Generation One link now points to https://generationoneict.com (its live domain); the Academy link stays on htmlpreview.github.io until its hosting is up. Per Jacob, sites use workers.dev/live URLs until the main domain moves in July 2027.
  - `css/styles.css`: the unused `.ministry-link img` rules were changed from 234x234 / 180x180 squares to 240x80 / 180x60, to match the standard. No HTML uses `.ministry-link`.
  - The bar is loaded by `index.html` and `about.html`, and both were checked.

- Temple Baptist Academy logos, following the TBA logo guidance (Jacob's decision, Dec 21, 2026, 11:56 AM CT).
  - Ministry bar (`js/ministry-bar.js`): the Academy logo now uses the local compact white eagle `img/logo/tba-eagle-256.png` (256x256, about 16 KB) instead of the 2000x2000 `TBA.png` (about 468 KB). `TBA.png` is left in the repo but is no longer referenced.
  - Homepage "Christian School" card (`index.html`): added the round TBA seal `img/logo/tba-seal-256.png` (256x256, about 16 KB), shown at 128x128 with alt text "Temple Baptist Academy seal".
  - `js/site-content.js`: when saved homepage blocks from Firestore replace the feature cards, the seal is put back on the card titled "Christian School", so it does not disappear.
  - `css/styles.css`: removed the unused outlined `.school-mark` rule and its `.school-mark` entry in the 760px media query (no HTML used the class); added `.feature-card .school-seal` styling.

### Fixed
- Restored the missing homepage image `people-of-tbc.jpg` (referenced by `index.html` and `content.json`), which was never committed to the repo and returned 404.
  - Source: the church's own Teen Ministry photo (IMG_0609) from the old live site, https://www.tbcwichita.com/ministries/teen-ministry (original: https://dq5pwpg1q8ru0.cloudfront.net/2021/04/05/11/04/25/f2afe17a-0593-4f16-977c-71a29b812f3b/IMG_0609.JPG).
  - Resized to 1600x900 and compressed to about 275 KB. No HTML, CSS, or JS changes.
  - Note: the homepage editor can still replace this photo with one saved in Firebase; the saved Firebase Storage photo currently fails to load (billing closed).

## 2026-12-21 - HTML ampersands
- Escaped raw `&` as `&amp;` in index.html (lines 53, 102) and visit.html (lines 118, 162) so the HTML validates in the QA suite. No visible change.
