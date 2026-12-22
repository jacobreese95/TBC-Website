# Testing — TBC-Website (main church website)

Lightweight QA suite for this static site. It adds test and CI infrastructure only;
it does not change any site code.

## Quick start

```bash
npm ci
npx playwright install --with-deps chromium   # once per machine
npm test
```

`npm test` runs every check below in order and prints a PASS/FAIL summary. It exits
non-zero if any check fails. Later checks still run when an earlier one fails.

| Check | Command | What it does |
|---|---|---|
| JS syntax | `npm run test:syntax` | `node --check` on every `.js`, `.mjs`, `.cjs` file (skips `node_modules`) |
| HTML validation | `npm run test:html` | `html-validate "**/*.html"` with the tuned config in `.htmlvalidate.json` |
| Local links/assets | `npm run test:links` | Every local `href`, `src`, `poster`, `srcset`, meta-refresh target, CSS `url()`/`@import`, and URL-type field in JSON (`src`, `url`, `featurePhoto`, ...) must resolve to a file, case-sensitively |
| External links (opt-in) | `npm run test:links:external` | Same, plus requests every external `http(s)` URL and fails on HTTP >= 400 or network errors. Not part of `npm test`, so CI does not depend on third-party sites |
| Visual regression | `npm run test:visual` | Playwright screenshot diffs (`tests/visual.spec.js`) against baselines in `tests/__screenshots__/visual.spec.js/` (also runs inside `npm test`) |
| Smoke tests | `npm run test:smoke` | Playwright (Chromium) against a local static server (`scripts/static-server.mjs`) |

## Smoke tests

`tests/smoke-pages.js` opens every HTML page in the repo and checks:

- HTTP 200 from the local server, and the file is a real HTML document;
- no uncaught JavaScript exceptions and no `console.error` messages;
- no failed **local** requests (for example a missing image or script, HTTP 404).

Failed **external** requests (Google Fonts, YouTube, Firebase, ...) are recorded as
test annotations but do not fail the run. Redirects are recorded as annotations.
Service workers are blocked so each run sees fresh files.

`tests/smoke.spec.js` adds site-specific checks for key elements and navigation:

- home page shows the header, main nav, hero video, footer and the ministry bar injected by `js/ministry-bar.js`;
- each main nav link (Visit, About, Sermons, Give, Contact) opens the right page;
- legacy `admin.html` redirects back to the home page.

## HTML validation config

`.htmlvalidate.json` extends `html-validate:recommended` and changes these rules.
Style-only and formatting rules are turned off or downgraded to warnings. Rules for
structural, correctness and accessibility errors stay at error level.

| Rule | Change | Why |
|---|---|---|
| `no-inline-style` | off | Style preference; inline `style=""` is valid HTML |
| `no-trailing-whitespace` | off | Formatting only |
| `tel-non-breaking` | off | Typographic preference for phone numbers |
| `no-autoplay` | off | UX preference; the muted looping hero video is intentional |
| `unique-landmark` | off | Repeated landmarks without labels are an authoring preference here; landmark presence is still checked by other rules |
| `no-deprecated-attr` | warn | Deprecated but still valid attributes (for example `frameborder`) |
| `void-style` | off | Self-closing void tags (`<link/>`) are a formatting choice |
| `attribute-empty-style` | off | `crossorigin=""` vs `crossorigin` is a formatting choice |
| `no-implicit-button-type` | warn | Best practice; only matters inside `<form>` |
| `no-implicit-input-type` | warn | Best practice; `<input>` defaults to `text` |

`.htmlvalidateignore` keeps `node_modules/` and Playwright output folders out of the scan.

Rules kept at error level include `no-raw-characters` (raw `&`), `element-permitted-content`,
`parser-error`, `element-required-attributes`, `aria-label-misuse`, `dialog-name`,
`empty-heading`, and duplicate IDs.

## Configuration

`qa.config.json`:

- `siteRoot`: folder served as the web root (and base for root-relative `/...` links).
- `port`: local port for the smoke-test server (override with `QA_PORT`).
- `linkIgnore`: optional list of regexes for local references to skip.

## CI

`.github/workflows/test.yml` (workflow name **Tests**, job id `test`, job name `test`)
runs on every pull request and every push to any branch:
`npm ci` → `npx playwright install --with-deps chromium` → `npm test`.

The status check name GitHub shows is **`test`** (workflow "Tests").

## Known failures on `main` when this suite was added

Results on `qa/test-suite` rebased onto `origin/main` 4738b36 (Dec 21, 2026, 12:20 PM CT),
which restored `people-of-tbc.jpg`:

- `index.html:53` and `index.html:102`: raw "&" must be encoded as "&amp;" (no-raw-characters).
- `visit.html:118` and `visit.html:162`: raw "&" must be encoded as "&amp;" (no-raw-characters).
- JS syntax, local links/assets and Playwright smoke tests pass (15/15 smoke tests).

Before that rebase, on 0b71a55, `index.html:66` and `content.json:18` referenced
`people-of-tbc.jpg`, which was missing, and the smoke tests for `/index.html` and
`/admin.html` failed with HTTP 404 for `/people-of-tbc.jpg`.

Note: `welcome.mp4` **is** present in this repo (the earlier survey listed it as missing by mistake).

`npm run test:links:external` reports HTTP 404 for the bare preconnect origins
`https://fonts.googleapis.com` and `https://fonts.gstatic.com`. Those are preconnect hints,
not pages, so this is not a broken link.

## Visual regression tests

`tests/visual.spec.js` compares full-page Chromium screenshots (`toHaveScreenshot`)
for `/index.html` at desktop (`1280x800`) and mobile (`390x844`) viewports against
committed baselines in `tests/__screenshots__/visual.spec.js/`:

- `home-desktop.png`
- `home-mobile.png`

To keep diffs deterministic across local Linux and CI (`ubuntu-latest`):

- Clock is frozen to `2026-06-15T12:00:00Z` with `locale: "en-US"` and `timezoneId: "America/Chicago"`.
- `/api/**` is stubbed to `{}` and live Firebase/Firestore network requests are aborted so CMS edits never drift the static homepage baseline.
- CSS animations are disabled (`animations: "disabled"`, `reducedMotion: "reduce"`) and `<video>` elements are masked.
- `maxDiffPixelRatio` is set to `0.01`.

Visual tests run automatically inside `npm test` (as part of `npx playwright test`),
and can also be run on their own:

```bash
npm run test:visual
```

When an intentional visual change is made to the homepage, regenerate the baselines
in Linux Chromium and commit the updated PNGs:

```bash
npx playwright test tests/visual.spec.js --update-snapshots
```
