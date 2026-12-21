# Changelog

## Unreleased

### Changed
- Temple Baptist Academy logos, following the TBA logo guidance (Jacob's decision, Dec 21, 2026, 11:56 AM CT).
  - Ministry bar (`js/ministry-bar.js`): the Academy logo now uses the local compact white eagle `img/logo/tba-eagle-256.png` (256x256, about 16 KB) instead of the 2000x2000 `TBA.png` (about 468 KB). `TBA.png` is left in the repo but is no longer referenced.
  - Homepage "Christian School" card (`index.html`): added the round TBA seal `img/logo/tba-seal-256.png` (256x256, about 16 KB), shown at 128x128 with alt text "Temple Baptist Academy seal".
  - `js/site-content.js`: when saved homepage blocks from Firestore replace the feature cards, the seal is put back on the card titled "Christian School", so it does not disappear.
  - `css/styles.css`: removed the unused outlined `.school-mark` rule and its `.school-mark` entry in the 760px media query (no HTML used the class); added `.feature-card .school-seal` styling.
