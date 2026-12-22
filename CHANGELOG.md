# Changelog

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
