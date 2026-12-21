# Changelog

## Unreleased

### Fixed
- Restored the missing homepage image `people-of-tbc.jpg` (referenced by `index.html` and `content.json`), which was never committed to the repo and returned 404.
  - Source: the church's own Teen Ministry photo (IMG_0609) from the old live site, https://www.tbcwichita.com/ministries/teen-ministry (original: https://dq5pwpg1q8ru0.cloudfront.net/2021/04/05/11/04/25/f2afe17a-0593-4f16-977c-71a29b812f3b/IMG_0609.JPG).
  - Resized to 1600x900 and compressed to about 275 KB. No HTML, CSS, or JS changes.
  - Note: the homepage editor can still replace this photo with one saved in Firebase; the saved Firebase Storage photo currently fails to load (billing closed).
