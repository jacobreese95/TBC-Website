# Changelog

## Unreleased - Navigation and Plan a Visit (`ux/nav-plan-visit`)
- Header "Plan a Visit" button on every page, linking to visit.html. It sits in a new `.header-actions` group next to the Menu button, outside the collapsible nav, so it stays visible on phones even when the menu is closed. Before, the header button was inside the nav (hidden behind Menu on phones) and said "Plan Your Visit" on index, visit and about, or "Church App" on sermons, give, contact and privacy.
- The "Church App" header link on sermons, give, contact and privacy is kept as a normal nav link (`.nav-app`), so no existing nav link is lost. All other nav links are unchanged.
- Mobile menu (760px and below): opens as a full-width panel with one row per link, each row at least 48px tall with dividers, on a solid background (near-black on the home page, white elsewhere). The Menu button and the Plan a Visit button are at least 44x44. On a 390px phone the header logo is capped at 170px wide so the logo, Plan a Visit and Menu fit on one line.
- Menu button now has `aria-controls="mainNav"` and updates `aria-expanded`; the nav has `aria-label="Main"`.
- Hero buttons: primary "Plan a Visit" (visit.html), then secondary "Watch Sermons" (sermons.html) and "Service Times" (#service-times). The old secondary button was "I'm New" (about.html). The service times band on the homepage now has `id="service-times"`. The lower "Plan Your Visit" button is renamed "Plan a Visit".
- Note: the header button keeps the existing colours on this branch. Its contrast fix (`.nav a.btn`) is on `a11y/contrast-focus`.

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
