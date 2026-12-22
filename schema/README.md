# TBC block schema v1

This folder defines the shared content format for editable pages on the TBC
Wichita websites. The main website (TBC-Website) renders it with
`js/blocks/`. The TBC church app will read the **same** documents and draw
them with its own native views, so this document describes the data, not the
HTML.

- Schema (JSON Schema, draft 2020-12): [blocks.v1.json](blocks.v1.json)
- Shared renderer, sanitizer, migration and loader: [../js/blocks/](../js/blocks/)
  (sanitize.js, migrate.js, render.js, load.js, loaded in that order).
  These files are plain-global (window.TBCBlocks) in the browser and CommonJS
  in Node, use no site-specific globals, and are meant to be copied into the
  TBC church app until there is a shared package.
- Tests: [../tests/blocks.test.mjs](../tests/blocks.test.mjs) (`npm run test:blocks`)

Phase 1 status: the schema, renderer, loader and migration exist. The homepage
still **reads and saves the old flat `website/home` document**. Nothing in
Firestore has been changed or migrated, and the new storage paths below are
not written by Phase 1. The /api/content/{id} Worker route is not built yet.

## Core rules

1. **Text is never HTML.** Every `text`, `title`, `label`, `alt` and similar
   field is plain text. Renderers must show it literally (on the web:
   `textContent`, never `innerHTML`). Formatting is expressed only through
   `marks` on `text` blocks.
2. **URLs are restricted.** Allowed: `http:`, `https:`, `mailto:`, `tel:`, and
   relative URLs (`visit.html`, `./x`, `../x`, `/x`, `#anchor`, `?query`).
   Everything else is dropped, including `javascript:`, `vbscript:`,
   `data:text/html`, and protocol-relative `//host/...`. Image sources (`src`
   of `image`, `logo`, and `card.image`) may additionally be
   `data:image/png|jpeg|webp|gif;base64,...`, because the current homepage
   editor stores cropped photos that way.
3. **Colours are palette names, never raw CSS.** See Background colours below.
4. **Unknown block types are skipped**, not rendered. A newer editor may add
   types; older renderers must ignore them safely.
5. **Block ids are stable and unique within a page.** Keep an id when the block
   is edited or moved.

## Document

This is the page-doc shape from the church app plan, which the content rules on
TBC-APP branch `feature/sitecontent-rules` (82d11c6) enforce. There is no
top-level `regions`.

A page is one document:

```json
{
  "schemaVersion": 1,
  "site": "site",
  "page": "home",
  "version": 1,
  "fields": {},
  "images": {
    "site.home.featurePhoto": { "url": "people-of-tbc.jpg", "alt": "People of Temple Baptist Church" }
  },
  "lists": {
    "site.home.features": {
      "blocks": [
        { "id": "site.home.features-1", "type": "card", "order": 0, "hidden": false, "locked": false,
          "props": { "title": "Bible Preaching", "text": "We preach and teach from the King James Bible..." } }
      ]
    }
  },
  "layout": {
    "site.home.features": { "cols": 2, "align": "left", "spacing": "md", "bg": "none" }
  },
  "updatedAt": "<server timestamp>",
  "updatedBy": "<firebase uid>"
}
```

| Field | Type | Required | Meaning |
|---|---|---|---|
| `schemaVersion` | integer, always `1` | yes | Lets readers pick the right parser. A reader that sees a higher version should not try to edit the document. |
| `site` | string: lowercase letters, digits, `-` | yes | Site id: `site` (main website), `app` (church app), `tba`, `genone`. The storage doc id is `{site}_{page}`. |
| `page` | string: lowercase letters, digits, `-`, `_` | yes | Page id, e.g. `home`, `visit`. |
| `version` | integer >= 1 | no in the schema, required by the rules | Published version. A create must have version 1; every later write increments it by exactly 1. |
| `updatedAt` | timestamp | no in the schema, required by the rules | Server time of the write (`serverTimestamp()`). |
| `updatedBy` | string | no in the schema, required by the rules | Uid of the admin who wrote it. |
| `fields` | object: slot key to plain-text string | no | Single text slots, e.g. `{"app.home.title": "Temple Baptist Church"}`. |
| `images` | object: slot key to image slot | no | Image slots (see below). |
| `lists` | object: slot key to `{"blocks": [Block, ...]}` | no | Ordered block lists (see below). |
| `layout` | object: slot key to layout options | no | Layout options per slot (see below). |
| `baseVersion` | integer | no | Drafts only (`contentDrafts`). The published version the draft was based on. |

The rules allow only these top-level keys (plus `baseVersion` on drafts).
History snapshots may also carry `publishedAt`, `publishedBy` and `note`; those
are storage metadata and are not part of this schema.

### Slot keys

Slot keys start with a lowercase letter or digit and may contain letters
(including uppercase, e.g. `app.home.serviceTimes`), digits, `.` and `-`.
Convention: `<site>.<page>.<slot>`, so the app and the main site never collide.

| Slot key | Where it is on the main site homepage | Stored in |
|---|---|---|
| `site.home.features` | The four numbered cards beside the feature photo ("Bible Preaching", "Family Ministries", "Christian School", "Outreach"). | `lists` (+ `layout`) |
| `site.home.steps` | The four numbered "first Sunday" cards ("Pull in and park", ...). | `lists` (+ `layout`) |
| `site.home.featurePhoto` | The feature photo `#cms-feature-photo` (legacy `featurePhoto` / `featureCrop`). | `images` |

### Image slot (`images[slotKey]`)

```json
{ "url": "people-of-tbc.jpg", "alt": "People of Temple Baptist Church", "crop": { "x": 0.1, "y": 0, "w": 0.8, "h": 1 } }
```

| Field | Type | Required | Meaning |
|---|---|---|---|
| `url` | image source | yes | Same URL rules as image `src`. |
| `alt` | plain text | no | Alternative text. |
| `crop` | crop object or null | no | Normalized 0..1 (see Crop). |
| `path`, `w`, `h` | string, integer, integer | no | Optional storage path and pixel size, as in the app plan. |

### Block list (`lists[slotKey]`)

```json
{ "blocks": [ { "id": "site.home.features-1", "type": "card", "order": 0, "props": { "title": "...", "text": "..." }, "hidden": false, "locked": false } ] }
```

`blocks` is required. Blocks are shown in `order` order (see Block).

### Layout (`layout[slotKey]`)

| Field | Type | Required | Meaning |
|---|---|---|---|
| `cols` | integer 1-6 | no | Columns on desktop. Mobile layouts stack to one column. |
| `align` | `left`, `center`, `right` | no | Horizontal alignment of content in the slot. |
| `spacing` | `none`, `sm`, `md`, `lg` | no | Gap between blocks. |
| `bg` | palette name or `none` | no | Slot background. |

The page template decides where each slot appears; editors change content
inside slots, not the page structure.

## Block

```json
{ "id": "site.home.features-1", "type": "card", "props": {}, "style": { "align": "center", "bg": "teal", "hideMobile": false } }
```

| Field | Type | Required | Meaning |
|---|---|---|---|
| `id` | non-empty string | yes | Unique within the page, stable across edits. |
| `type` | one of the types below | yes | Chooses the shape of `props`. |
| `props` | object | yes | Type-specific content. |
| `style` | object | no | Per-block look. |
| `order` | number | no | Sort position within its list. Blocks without `order` keep their array position, after ordered ones. |
| `hidden` | boolean | no | Kept in the document but not shown to visitors. |
| `locked` | boolean | no | The editor must not delete or move this block (e.g. the app's Admin tile). |
| `style.align` | `left`, `center`, `right` | no | Text alignment. |
| `style.bg` | palette name or `none` | no | Block background. |
| `style.hideMobile` | boolean | no | Hide the block on narrow screens. |

### Block types

| `type` | `props` | Notes |
|---|---|---|
| `heading` | `text` (plain text, required), `level` (integer 1-6, required) | Maps to h1-h6 on the web. |
| `text` | `text` (plain text, required), `marks` (array, optional) | A paragraph. |
| `image` | `src` (image source, required), `alt` (plain text, required), `crop` (crop object or null, optional), `width` (integer CSS pixels, optional) | `alt` may be empty for decorative images. |
| `logo` | `src` (image source, required), `alt` (plain text, required), `href` (URL, optional) | A logo, optionally linked. The TBA seal must never be recoloured or filtered. |
| `button` | `label` (plain text, required), `href` (URL, required), `variant` (`primary`, `secondary`, `text`; optional, default `primary`) | If `href` is unsafe the web renderer shows the label without a link. |
| `card` | `title` (plain text, required), `text` (plain text, required), `image` ({src, alt?}, optional), `href` (URL, optional) | |
| `cardGrid` | `cards` (array of card props, required) | A group of cards inside one block. |
| `serviceTime` | either `label` + `time` (one row, the app's form) or `rows` (array of {label, time}); all plain text | e.g. {"label": "Wednesday", "time": "7:00 PM"}. Renamed from `serviceTimes`. |
| `tile` | `label` (plain text, required), `icon` (short text such as an emoji, optional), `href` (URL, optional) | App home tiles. |
| `divider` | `style` (`line` or `space`, optional, default `line`) | Horizontal divider. |
| `spacer` | `size` (`none`, `sm`, `md`, `lg`; optional, default `md`) | Empty vertical space. |
| `embed` | `provider` (required), `url` (https URL on that provider, required) | `provider` allow-list: `youtube` (youtube.com, youtube-nocookie.com), `vimeo` (vimeo.com, player.vimeo.com), `googleMaps` (google.com, maps.google.com). Other providers or hosts are not rendered. |

### Marks (inline formatting in text blocks)

```json
{
  "text": "Join us this Sunday at 10 AM.",
  "marks": [
    { "type": "bold", "start": 8, "end": 12 },
    { "type": "link", "start": 22, "end": 27, "href": "visit.html" }
  ]
}
```

| Field | Meaning |
|---|---|
| `type` | `bold`, `italic`, or `link`. |
| `start` | First character index, inclusive. |
| `end` | Index after the last character, exclusive. |
| `href` | Required for `link`. Same URL rules as above. |

Offsets count **UTF-16 code units** in `text` (what JavaScript and Java/Kotlin
String indexing use; Swift should convert from UTF-16). Marks may overlap.
Marks outside the text are clipped; empty marks are ignored. A link mark with
an unsafe `href` is shown as plain text.

### Crop

```json
{ "x": 0.1, "y": 0.0, "w": 0.8, "h": 1.0 }
```

Fractions of the source image, 0..1: left, top, width, height. Same shape as
the legacy `featureCrop`. The web shows the crop with `object-fit: cover` and
`object-position` at the crop's centre.

### Background colours

| Name | Hex |
|---|---|
| `none` | (no background) |
| `slate` | #7a8fac |
| `teal` | #4cb8b9 |
| `blue` | #7bafdd |
| `lilac` | #ac8ce6 |
| `lime` | #b0dc77 |
| `plum` | #8845a5 |
| `charcoal` | #404040 |
| `silver` | #dcdcdc |

These match the CSS variables in `css/styles.css`.

## Migration from the legacy homepage document

The homepage editor currently stores a flat document in Firestore
`website/home` (and `users/<uid>.websiteHome`), with defaults in
`content.json`:

| Legacy key | Meaning |
|---|---|
| `feature1Title`, `feature1Text` ... `featureNTitle`, `featureNText` | Text of the static feature cards (they carry `data-cms` attributes). |
| `step1Title`, `step1Text` ... | Same for the first-Sunday cards. |
| `features`: [{"title": ..., "text": ...}] | Written by the editor's Save. When non-empty, replaces the feature cards. |
| `steps`: [{"title": ..., "text": ...}] | Same for the steps cards. |
| `featurePhoto` | Feature photo URL (or data URL). |
| `featureCrop` | {x, y, w, h} fractions, optional. |

`TBCBlocks.migrateLegacyHome(legacy, options)` returns a v1 document:

- `lists["site.home.features"]`: one `card` block per card, ids
  `site.home.features-1`, `-2`, and so on. If `features` is a non-empty array it is used (same rule as the old
  renderer). Otherwise the numbered `featureNTitle` / `featureNText` keys are
  used, falling back to the static card text from `index.html`
  (`options.staticCards.features`). As in the old code, a flat key only
  replaces the static text when it is truthy.
- `lists["site.home.steps"]`: same with `steps` / `stepNTitle` / `stepNText`.
- `images["site.home.featurePhoto"]`: `{ url, alt, crop? }` with `url` from
  `featurePhoto` (or `options.staticPhoto`) and `crop` from `featureCrop` when
  present.
- `fields` is empty and `site` is `site` (override with `options.site`).
- `TBCBlocks.legacyFromV1(doc)` converts back to the flat shape.
- Card titles and texts are copied as plain strings. If a legacy value
  contained HTML markup, it becomes literal text (the old renderer injected it
  as HTML; that was the XSS risk).

The migration is pure: it reads its input and returns a new object. It does
not write anywhere.

## Rendering on the website

`js/blocks/` builds every node with `document.createElement` and
`textContent`. The homepage feature and steps cards are drawn by
`TBCBlocks.renderFeatureCards(list, { schoolSeal })`, where `list` is a `lists[slotKey]` value (or any `{ blocks: [...] }`), which produces the same
markup as before:

```html
<article class="feature-card"><span>01</span><h3>...</h3><p>...</p></article>
```

With `schoolSeal: true`, the card titled "Christian School" also gets
`<img class="school-seal" src="img/logo/tba-seal-256.png" alt="Temple Baptist Academy seal" width="128" height="128" loading="lazy">`
before its h3.

As before, the cards are only re-drawn when the saved data has a non-empty
`features` / `steps` array. Otherwise the static cards in `index.html` stay,
filled from the flat keys.

Other API on `window.TBCBlocks` (and `module.exports` in Node):
`renderBlock(block, document)`, `renderRegion(list, document)` (returns a
DocumentFragment), `replaceChildren(container, fragment)`, `safeUrl(url)`,
`safeImageSrc(src)`, `safeEmbedUrl(provider, url)`, `PALETTE`.

## Storage paths (shared with the church app)

Firestore document id: `{site}_{page}`, for example `site_home` (main website
home page) or `app_home` (church app home page).

| Path | Contents | Access |
|---|---|---|
| `content/{site}_{page}` | Published v1 page document. The only document visitors read. | Public read. Admin write. |
| `contentDrafts/{site}_{page}` | Working draft, same shape plus `baseVersion`. | Admin only (read and write). |
| `contentHistory/{site}_{page}/versions/{v}` | Immutable snapshot written on each publish (`publishedAt`, `publishedBy`, optional `note`). | Admin read. Create by admin. No update or delete (append-only). |

Rules:

- Every write to the published doc increments `version` by exactly 1.
- Publishing is one batched write: published doc (`version` + 1), history
  snapshot, and the draft's `baseVersion`. If the published `version` no longer
  equals the draft's `baseVersion`, the publish is refused (two admins editing).
- Rollback copies an old snapshot into the draft and publishes it as a new
  version, so history only grows.
- Rules for these paths go to the Security Bot as one PR against
  `TBC-APP/firestore.rules`.

Public reads go through a cached Worker route, `GET /api/content/{id}`, to
protect the Firestore Spark quota. If that route is missing or fails, readers
fall back to `content.json` in the repo.

`TBCBlocks.loadContent(id, options)` (in `js/blocks/load.js`) implements this:
it tries `/api/content/{id}`, then an optional caller-supplied legacy source,
then `content.json`, and returns `{ id, source, format, doc, legacy }` where
`doc` is always v1. The data source is therefore swappable without changing
the renderer.

Transition: the main homepage still reads Firestore `website/home` (after the
defaults above) and still saves the legacy flat shape to `website/home`.
`website/home` stays as it is until a later phase migrates it to
`content/site_home`.

## Editing permissions on the main site (Phase 1)

- Edit mode and the edit bar appear only for admins, matching `isAdmin()` in
  `TBC-APP/firestore.rules`: the custom claim `admin == true`, or
  `users/{uid}.role == 'admin'` and `users/{uid}.approved == true`.
- The personal override `users/{uid}.websiteHome` is no longer read or written.
  Before, it replaced the shared homepage for that signed-in user, and Save
  wrote it.
- Save still writes the legacy flat shape to `website/home` and keeps the
  "Saving..." / "Saved" / "Not saved..." status.

## Edit-key attributes

Plain-text slots can be marked `data-cms="<key>"` (main site today) or
`data-edit-key="<key>"` (app convention). Both map to the same key. If an
element has both with different values, `data-edit-key` wins. Helpers:
`TBCBlocks.editKey(element)`, `TBCBlocks.findEditElements(root, key?)`,
`TBCBlocks.setEditText(root, key, text)`.
