// TBC Website edge Worker: redirect plain HTTP -> HTTPS (301), then serve static assets
// (with single byte-range support, fix/video-range-requests).
// Ported from jacobreese95/generation-one PR #25 (fix/https-redirect).
// Static assets live in the repo root (src/ is excluded via .assetsignore).

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// The six security headers from the "/*" block of _headers, applied to the redirect
// response, which the Worker creates itself (asset responses get them from _headers).
// tests/worker.test.mjs fails if these drift from _headers.
export const SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self' https://www.gstatic.com https://cdn.jsdelivr.net 'sha256-8FTf/J8KTPYJZN8U663Va20YRb5SBxlLfaNXT/WHTNc=' 'sha256-aNh1gGBieGT84KOu4ic49aIaaslODSfPsGPEcfScc3Y=' 'sha256-rnSilqx70ysJSINaYijSOVvGOzG2uzSgg0sneaLAnns=' 'sha256-BXNjHdkWYetO0CK0bZNpwk2SfEsd/Tqo5tjDh/5NPv4=' 'sha256-H3LtDOzWEO2TrW2NrFAJZbLGlCEDlSsAAjavGJMdc2o='; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; img-src 'self' data: blob: https://firebasestorage.googleapis.com; font-src 'self' https://fonts.gstatic.com; media-src 'self'; connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firebasestorage.googleapis.com https://tbc-app.jacobreese95.workers.dev; frame-src https://www.youtube.com https://youtube.com https://www.youtube-nocookie.com https://youtube-nocookie.com https://player.vimeo.com https://www.google.com https://maps.google.com https://tbc-app-60125.firebaseapp.com; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https://formsubmit.co; frame-ancestors 'none'; upgrade-insecure-requests",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "accelerometer=(), autoplay=(self), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=()",
};

function parseCfVisitorScheme(header) {
  if (!header) return null;
  try {
    const parsed = JSON.parse(header);
    return typeof parsed?.scheme === "string" ? parsed.scheme.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function isPlainHttp(request) {
  const url = new URL(request.url);
  const cfScheme = parseCfVisitorScheme(request.headers.get("cf-visitor"));
  const xfp = (request.headers.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();

  if (LOOPBACK_HOSTS.has(url.hostname)) {
    // Allow plain HTTP on loopback during local dev unless the caller explicitly simulates HTTP via headers.
    return cfScheme === "http" || xfp === "http";
  }

  if (url.protocol === "http:") return true;
  if (cfScheme !== null) return cfScheme === "http";
  return xfp === "http";
}

// Byte-range support (fix/video-range-requests). Workers static assets ignore
// Range and answer 200 with the whole file, so Chrome reports the hero video as
// not seekable and the page's seek past the intro (to 3.6 s) never happens.
// Serve single byte ranges from the asset response instead.
export function parseRange(header, size) {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return null; // not a single byte range: ignore it
  let start, end;
  if (m[1] === "") {
    const suffix = Number(m[2]);
    if (suffix === 0 || size === 0) return { unsatisfiable: true };
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
    if (start >= size || start > end) return { unsatisfiable: true };
  }
  return { start, end };
}

async function serveAsset(request, env) {
  const rangeHeader = request.headers.get("range");
  if (request.method !== "GET" || !rangeHeader) return env.ASSETS.fetch(request);

  // Ask for the full file so the slice comes from a complete 200 response.
  const fullRequest = new Request(request);
  fullRequest.headers.delete("range");
  fullRequest.headers.delete("if-range");
  const res = await env.ASSETS.fetch(fullRequest);
  if (res.status !== 200) return res;

  // If-Range: serve the range only if the validator still matches.
  const ifRange = request.headers.get("if-range");
  if (ifRange && ifRange !== res.headers.get("etag") && ifRange !== res.headers.get("last-modified")) return res;

  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  const range = parseRange(rangeHeader, size);
  if (!range) return new Response(buf, { status: 200, headers: res.headers });

  const headers = new Headers(res.headers);
  headers.set("Accept-Ranges", "bytes");
  headers.delete("content-encoding");
  if (range.unsatisfiable) {
    headers.set("Content-Range", "bytes */" + size);
    headers.delete("content-length");
    return new Response(null, { status: 416, headers });
  }
  const body = buf.slice(range.start, range.end + 1);
  headers.set("Content-Range", "bytes " + range.start + "-" + range.end + "/" + size);
  headers.set("Content-Length", String(body.byteLength));
  return new Response(body, { status: 206, headers });
}

export default {
  async fetch(request, env) {
    if (isPlainHttp(request)) {
      const target = new URL(request.url);
      target.protocol = "https:";
      return new Response(null, {
        status: 301,
        headers: { Location: target.toString(), ...SECURITY_HEADERS },
      });
    }

    return serveAsset(request, env);
  },
};
