# Changelog

## Unreleased - Academy link and ministry bar (`fix/academy-link`)
- `js/ministry-bar.js`: the Academy link now goes to https://tbc-academy.jacobreese95.workers.dev (checked: returns HTTP 200) instead of the htmlpreview.github.io preview.
- `js/ministry-bar.js`: the three bar logo images now have `alt=""`. Each link already shows a visible label (Church, Generation One, Academy), so the images are decorative and screen readers no longer read the name twice.
- `js/ministry-bar.js`: the TBA eagle in the bar is now 100% of the box height (80px desktop, 60px mobile, `object-fit: contain`) instead of 90%.
- Label colour and bar style are unchanged, pending Jacob's choice of label contrast treatment.
- New `docs/ministry-bar.md`: the canonical ministry bar markup and CSS for the other TBC sites to copy.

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
