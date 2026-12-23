# Security headers: branch `fix/security-headers`

Branched from `origin/main` at `45a5713`, fast-forwarded to `094b580` (PR #39), then merged `origin/main` at `62a92f3` (PR #40, async Google Fonts). Branch only: nothing pushed to `main`.

## Problem
Security finding D-3: the live site (https://tbc-website.jacobreese95.workers.dev/) sent no security headers.

## Change
New `_headers` file in the repo root, modelled on TBC-Academy's. The deploy root is the repo root, and `_headers` is not listed in `.assetsignore`, so Workers static assets read it and apply it to every response. The file itself is not served (`/_headers` returns 404).

```
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' https://www.gstatic.com https://cdn.jsdelivr.net 'sha256-+zt65K4x/F83mgsCI4pn48sUr/jHfIDuL/2MPeNOmhs=' 'sha256-aNh1gGBieGT84KOu4ic49aIaaslODSfPsGPEcfScc3Y=' 'sha256-rnSilqx70ysJSINaYijSOVvGOzG2uzSgg0sneaLAnns=' 'sha256-BXNjHdkWYetO0CK0bZNpwk2SfEsd/Tqo5tjDh/5NPv4=' 'sha256-H3LtDOzWEO2TrW2NrFAJZbLGlCEDlSsAAjavGJMdc2o='; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; img-src 'self' data: blob: https://firebasestorage.googleapis.com; font-src 'self' https://fonts.gstatic.com; media-src 'self'; connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firebasestorage.googleapis.com https://tbc-app.jacobreese95.workers.dev; frame-src https://www.youtube.com https://youtube.com https://www.youtube-nocookie.com https://youtube-nocookie.com https://player.vimeo.com https://www.google.com https://maps.google.com; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https://formsubmit.co; frame-ancestors 'none'; upgrade-insecure-requests
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: accelerometer=(), autoplay=(self), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=()
```

## Why each CSP allowance is there
- `fonts.googleapis.com` (style) and `fonts.gstatic.com` (font): Google Fonts on all 8 public pages.
- `www.gstatic.com` (script): Firebase JS SDK 10.14.1 (modular app, auth and firestore since fix/auth-modular-no-apijs; compat before that), loaded by `js/site-content.js` on the homepage for every visitor.
- `cdn.jsdelivr.net` (script and style): Cropper.js 1.6.2, loaded only when an admin enters edit mode.
- Inline scripts: allowed by SHA-256 hashes, not `'unsafe-inline'`. `tests/security-headers.spec.js` recomputes the hashes, so editing an inline script without updating `_headers` fails CI.
- The Menu button's inline `onclick` on all 8 public pages was moved into `js/nav-menu.js` (same toggle of `.open` and `aria-expanded`), so the CSP needs neither `'unsafe-inline'` nor `'unsafe-hashes'`. Escape, focus return and outside-click close are unchanged.
- `js/async-fonts.js` (PR #40) is same-origin and has no inline JS. The font origins are unchanged.
- `style-src 'unsafe-inline'`: `js/ministry-bar.js` injects a `<style>` element, `events.html` has a `<style>` block, four pages use `style=""` attributes, and the renderer and editor set element styles.
- `img-src` `firebasestorage.googleapis.com`: images saved by the visual editor. `blob:` is for the cropper preview, `data:` for CSS images.
- `media-src 'self'`: the hero video `welcome.mp4` (poster `img/hero-poster.webp`) is self-hosted.
- `connect-src`: Firestore (`firestore.googleapis.com`), Auth (`identitytoolkit.googleapis.com`, `securetoken.googleapis.com`), Storage (`firebasestorage.googleapis.com`, fetched by the cropper), and the public events API (`tbc-app.jacobreese95.workers.dev`).
- `frame-src`: YouTube and YouTube-nocookie embeds, plus Vimeo and Google Maps, which the block renderer's embed allow-list also permits. The Firebase Auth helper iframe origin `tbc-app-60125.firebaseapp.com` was removed in fix/auth-modular-no-apijs: auth now uses the modular SDK with no popup/redirect resolver, so no auth iframe or apis.google.com script is loaded.
- `form-action`: `'self'` and `https://formsubmit.co`, the visit form's action. The contact page has no form.
- Tithely, Google Maps directions, Facebook, Instagram, YouTube channel, the church app, Academy and Generation One are plain outbound links, so they need no CSP entry. Nothing embeds Tithely or loads the Meta Pixel.
- `frame-ancestors 'none'` with `X-Frame-Options: DENY`: the editor edits the homepage in place and does not preview it in an iframe.
- `upgrade-insecure-requests`: harmless on the live HTTPS site. On local plain-HTTP `wrangler dev`, WebKit upgrades the site's own files to https and they fail to load. Chromium (used by CI) is not affected.

## Checks
- `npx wrangler dev` locally: `/`, `/css/styles.css`, `/welcome.mp4` and 404 responses all return the six headers.
- Chromium at 1280 and 390 px, all 8 pages plus `admin.html` (which redirects to the homepage): 0 CSP violations. Fonts load, the inline scripts set the footer year, the Menu button opens the nav, the login dialog opens, a failed sign-in reaches Identity Toolkit, the events API is fetched, and Firestore is read.
- `npm test`: see the pull request / report.
