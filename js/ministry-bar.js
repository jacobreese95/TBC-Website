(function () {
  if (document.querySelector('.ministry-bar')) return;
  // Label font size (16px at every breakpoint) lives in css/styles.css, not here (refactor/ministry-bar-css).
  // Shared ministry bar standard (TBC Design Consistency Bot, Dec 21, 2026):
  // 240x80 logo boxes on desktop, 180x60 on mobile, object-fit: contain, on #7a8fac, label below.
  // Church wordmark and TBA eagle artwork about 64px tall (48px mobile); Generation One at 94% of its
  // fitted size so its artwork also lands at about 64px. All three rendered as white silhouettes.
  var style = document.createElement('style');
  style.textContent =
    '.ministry-bar{display:flex;justify-content:center;align-items:flex-start;gap:2.5rem;flex-wrap:wrap;background:#7a8fac;padding:2rem 1rem 2.4rem}' +
    '.ministry-bar a,.ministry-bar a .label{color:#0D1B40;font-weight:700;text-transform:uppercase;letter-spacing:.04em}' +
    '.ministry-bar a{display:flex;flex-direction:column;align-items:center;gap:.75rem;text-decoration:none;line-height:1.2}' +
    '.ministry-bar a:hover,.ministry-bar a:focus-visible{color:#0D1B40}' +
    '.ministry-bar a:hover{text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:2px}' +
    '.ministry-bar a:focus-visible{outline:2px solid #fff;outline-offset:2px;border-radius:4px}' +
    '.ministry-bar .ministry-logo{display:flex;align-items:center;justify-content:center;width:240px;height:80px;background:#7a8fac}' +
    '.ministry-bar .ministry-logo img{display:block;width:100%;height:100%;max-width:100%;object-fit:contain;background:transparent;border-radius:0;filter:brightness(0) invert(1)}' +
    '.ministry-bar .ministry-logo-genone img{width:94%;height:94%}' +
    '.ministry-bar .ministry-logo-academy img{width:100%;height:100%}' +
    '@media (max-width:860px){.ministry-bar{gap:2.5rem}.ministry-bar .ministry-logo{width:180px;height:60px}}' +
    '@media (max-width:760px){.ministry-bar{gap:1.5rem;padding:1.5rem 1rem 1.8rem}}';
  document.head.appendChild(style);
  var bar = document.createElement('nav');
  bar.className = 'ministry-bar';
  bar.setAttribute('aria-label', 'Church ministries');
  bar.innerHTML =
    '<a href="/"><span class="ministry-logo ministry-logo-church"><img src="/img/logo/tbc-wordmark-160-opt.png" srcset="/img/logo/tbc-wordmark-160-opt.png 1x, /img/logo/tbc-wordmark-320-opt.png 2x" alt="" width="274" height="80" loading="lazy" decoding="async"></span><span>Church</span></a>' +
    '<a href="https://generationoneict.com"><span class="ministry-logo ministry-logo-genone"><img src="/img/logo/gen-one-logo-160-opt.png" srcset="/img/logo/gen-one-logo-160-opt.png 1x, /img/logo/gen-one-logo-320-opt.png 2x" alt="" width="252" height="80" loading="lazy" decoding="async"></span><span>Generation One</span></a>' +
    '<a href="https://tbc-academy.jacobreese95.workers.dev"><span class="ministry-logo ministry-logo-academy"><img src="/img/logo/tba-eagle-256-opt.png" alt="" width="80" height="80" loading="lazy" decoding="async"></span><span>Academy</span></a>';
  document.body.appendChild(bar);
})();
