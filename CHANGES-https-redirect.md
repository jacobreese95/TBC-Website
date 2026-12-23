# fix/https-redirect

Base: main 744fb9f. Ported from jacobreese95/generation-one PR #25.

- src/worker.mjs: returns a 301 from plain http:// to the same https:// URL, keeping the path and query string. Everything else goes to env.ASSETS.fetch(request).
  - CF-Visitor's scheme takes precedence over X-Forwarded-Proto. On loopback hosts (local dev) plain HTTP is allowed unless CF-Visitor or X-Forwarded-Proto says http.
  - The 301 is built by the Worker, so the Worker adds the six _headers security headers to it. Their values are copied from _headers, and tests/worker.test.mjs fails if they drift.
- wrangler.jsonc (new; the repo had none): "main": "src/worker.mjs", assets "binding": "ASSETS", "run_worker_first": true.
- .assetsignore: adds src/ so /src/worker.mjs is not served.
- tests/worker.test.mjs: 12 node --test tests, run by npm test.
- _headers: unchanged. Asset responses, including 404s, still get _headers from the static assets layer.
