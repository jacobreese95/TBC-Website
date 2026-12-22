/* Image fallback (perf/hero-media).
   For every <img data-fallback-src="...">, if the image fails to load, swap in the fallback.
   Also handles images that already failed before this script ran (complete && naturalWidth === 0).
   Only relative fallback paths are accepted (no scheme, no leading "/", no "//").
   The error listener stays attached, so a src set later by js/site-content.js is covered too. */
(function () {
  function isRelative(path) {
    if (!path) return false;
    if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return false; // http:, https:, data:, etc.
    if (path.indexOf('//') === 0 || path.charAt(0) === '/') return false;
    return true;
  }
  function swap(img) {
    var fb = img.getAttribute('data-fallback-src');
    if (!isRelative(fb)) return;
    var current = img.getAttribute('src') || '';
    if (current === fb || current.slice(-fb.length - 1) === '/' + fb) return; // the fallback itself failed; stop
    img.setAttribute('data-fallback-applied', 'true');
    img.style.objectPosition = '';
    img.removeAttribute('srcset');
    img.src = fb;
  }
  function attach(img) {
    var fb = img.getAttribute('data-fallback-src');
    if (!isRelative(fb)) return;
    img.addEventListener('error', function () { swap(img); });
    img.addEventListener('load', function () {
      // allow a later failure (e.g. editor or CMS sets a new src) to fall back again
      if (img.getAttribute('src') !== fb) img.removeAttribute('data-fallback-applied');
    });
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) swap(img);
  }
  function init() {
    var imgs = document.querySelectorAll('img[data-fallback-src]');
    for (var i = 0; i < imgs.length; i++) attach(imgs[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
