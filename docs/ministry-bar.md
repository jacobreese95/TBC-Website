# Ministry bar: canonical snippet (main site)

Owner: TBC-Website (`js/ministry-bar.js`). The other TBC sites (church app, Temple Baptist Academy, Generation One) copy this version so the bar looks the same everywhere.

Status, Dec 22, 2026: Jacob approved navy top-bar labels for all four sites. Labels are navy #0D1B40 on the flat #7a8fac bar (5.09:1).

## Rules
- Background: `#7a8fac` on the bar and on each logo box.
- Logo boxes: 240x80 px on desktop, 180x60 px at 860px wide and below (the bar wrapped between 761 and 831px with 760); the gap stays 2.5rem down to 761px and is 1.5rem at 760px and below.
- Logos: `object-fit: contain`, no background, hosted locally (no hotlinks).
- Label under each logo: navy #0D1B40, bold, uppercase, letter-spacing .04em, 15.2px (14px at 860px wide and below).
- Hover: underline, 3px offset, 2px thickness. Keyboard focus: 2px white outline, 2px offset, 4px radius.
- Logos are white silhouettes (`filter: brightness(0) invert(1)`).
- The TBA eagle fills the box height: 100% (80px desktop, 60px mobile). One eagle size everywhere.
- Generation One logo is drawn at 94% of its box.
- The round TBA seal (`tba-seal-256.png`) is never put through the white filter. It is not used in the bar; it appears on the homepage "Christian School" card in its original colours.
- Each link has a visible text label, so the logo images are decorative: `alt=""`.
- Links:
  - Church: `index.html` on the main site (the other sites link to the main site URL, https://tbc-website.jacobreese95.workers.dev/).
  - Generation One: https://generationoneict.com
  - Academy: https://tbc-academy.jacobreese95.workers.dev
  - Sites use workers.dev and live URLs until the main domain moves in July 2027.

## Markup
The script adds this `<nav>` at the end of `<body>`:

```html
<nav class="ministry-bar" aria-label="Church ministries">
  <a href="index.html"><span class="ministry-logo ministry-logo-church"><img src="img/logo/tbc-wordmark-160.png" srcset="img/logo/tbc-wordmark-160.png 1x, img/logo/tbc-wordmark-320.png 2x" alt="" width="274" height="80"></span><span>Church</span></a>
  <a href="https://generationoneict.com"><span class="ministry-logo ministry-logo-genone"><img src="img/logo/gen-one-logo-160.png" srcset="img/logo/gen-one-logo-160.png 1x, img/logo/gen-one-logo-320.png 2x" alt="" width="252" height="80"></span><span>Generation One</span></a>
  <a href="https://tbc-academy.jacobreese95.workers.dev"><span class="ministry-logo ministry-logo-academy"><img src="img/logo/tba-eagle-256.png" alt="" width="80" height="80"></span><span>Academy</span></a>
</nav>
```

## CSS
```css
.ministry-bar{display:flex;justify-content:center;align-items:flex-start;gap:2.5rem;flex-wrap:wrap;background:#7a8fac;padding:2rem 1rem 2.4rem}
.ministry-bar a,.ministry-bar a .label{color:#0D1B40;font-weight:700;font-size:15.2px;text-transform:uppercase;letter-spacing:.04em}
.ministry-bar a{display:flex;flex-direction:column;align-items:center;gap:.75rem;text-decoration:none;line-height:1.2}
.ministry-bar a:hover,.ministry-bar a:focus-visible{color:#0D1B40}
.ministry-bar a:hover{text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:2px}
.ministry-bar a:focus-visible{outline:2px solid #fff;outline-offset:2px;border-radius:4px}
.ministry-bar .ministry-logo{display:flex;align-items:center;justify-content:center;width:240px;height:80px;background:#7a8fac}
.ministry-bar .ministry-logo img{display:block;width:100%;height:100%;max-width:100%;object-fit:contain;background:transparent;border-radius:0;filter:brightness(0) invert(1)}
.ministry-bar .ministry-logo-genone img{width:94%;height:94%}
.ministry-bar .ministry-logo-academy img{width:100%;height:100%}
@media (max-width:860px){.ministry-bar{gap:2.5rem}.ministry-bar .ministry-logo{width:180px;height:60px}.ministry-bar a,.ministry-bar a .label{font-size:14px}}
@media (max-width:760px){.ministry-bar{gap:1.5rem;padding:1.5rem 1rem 1.8rem}}
```

The simplest way to reuse it is to copy `js/ministry-bar.js` and the files in `img/logo/`, then adjust the Church link.
