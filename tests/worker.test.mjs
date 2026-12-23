// HTTP -> HTTPS redirect Worker (fix/https-redirect), ported from generation-one PR #25.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import worker, { isPlainHttp, SECURITY_HEADERS } from "../src/worker.mjs";

const HOST = "tbc-website.jacobreese95.workers.dev";

function makeAssets(status = 200, body = "ok") {
  const calls = [];
  return {
    calls,
    ASSETS: {
      async fetch(req) {
        calls.push(req.url);
        return new Response(body, { status, headers: { "X-From-Assets": "1" } });
      },
    },
  };
}

function headersFile() {
  const text = fs.readFileSync(path.resolve(import.meta.dirname, "..", "_headers"), "utf8");
  const h = {};
  let inAll = false;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    if (!/^\s/.test(raw)) { inAll = raw.trim() === "/*"; continue; }
    const i = raw.indexOf(":");
    if (i > 0 && inAll) h[raw.slice(0, i).trim().toLowerCase()] = raw.slice(i + 1).trim();
  }
  return h;
}

describe("HTTP -> HTTPS 301 redirect Worker", () => {
  it("redirects plain http:// to https:// with 301, keeping path and query", async () => {
    const { ASSETS, calls } = makeAssets();
    const res = await worker.fetch(new Request("http://" + HOST + "/visit.html?pv=off&a=1"), { ASSETS });
    assert.equal(res.status, 301);
    assert.equal(res.headers.get("location"), "https://" + HOST + "/visit.html?pv=off&a=1");
    assert.equal(calls.length, 0);
  });

  it("redirects HEAD requests over plain http://", async () => {
    const { ASSETS } = makeAssets();
    const res = await worker.fetch(new Request("http://" + HOST + "/", { method: "HEAD" }), { ASSETS });
    assert.equal(res.status, 301);
    assert.equal(res.headers.get("location"), "https://" + HOST + "/");
  });

  it("CF-Visitor http wins over X-Forwarded-Proto https", async () => {
    const { ASSETS, calls } = makeAssets();
    const req = new Request("https://" + HOST + "/about.html?x=1", {
      headers: { "CF-Visitor": '{"scheme":"http"}', "X-Forwarded-Proto": "https" },
    });
    assert.equal(isPlainHttp(req), true);
    const res = await worker.fetch(req, { ASSETS });
    assert.equal(res.status, 301);
    assert.equal(res.headers.get("location"), "https://" + HOST + "/about.html?x=1");
    assert.equal(calls.length, 0);
  });

  it("CF-Visitor https wins over a spoofed X-Forwarded-Proto http (no redirect loop)", async () => {
    const { ASSETS, calls } = makeAssets();
    const req = new Request("https://" + HOST + "/", {
      headers: { "CF-Visitor": '{"scheme":"https"}', "X-Forwarded-Proto": "http" },
    });
    assert.equal(isPlainHttp(req), false);
    const res = await worker.fetch(req, { ASSETS });
    assert.equal(res.status, 200);
    assert.equal(calls.length, 1);
  });

  it("passes https:// requests through to env.ASSETS.fetch unchanged", async () => {
    const { ASSETS, calls } = makeAssets(200, "hello");
    const res = await worker.fetch(new Request("https://" + HOST + "/css/styles.css"), { ASSETS });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("X-From-Assets"), "1");
    assert.equal(await res.text(), "hello");
    assert.deepEqual(calls, ["https://" + HOST + "/css/styles.css"]);
  });

  it("passes 404 asset responses through unchanged", async () => {
    const { ASSETS } = makeAssets(404, "not found");
    const res = await worker.fetch(new Request("https://" + HOST + "/nope"), { ASSETS });
    assert.equal(res.status, 404);
    assert.equal(res.headers.get("X-From-Assets"), "1");
  });

  it("uses X-Forwarded-Proto http only when CF-Visitor is absent", async () => {
    const { ASSETS } = makeAssets();
    const res = await worker.fetch(new Request("https://" + HOST + "/js/nav-menu.js", { headers: { "X-Forwarded-Proto": "http" } }), { ASSETS });
    assert.equal(res.status, 301);
    assert.equal(res.headers.get("location"), "https://" + HOST + "/js/nav-menu.js");
  });

  it("ignores a malformed CF-Visitor header", async () => {
    const { ASSETS } = makeAssets();
    const res = await worker.fetch(new Request("https://" + HOST + "/", { headers: { "CF-Visitor": "not-json" } }), { ASSETS });
    assert.equal(res.status, 200);
  });

  it("allows plain http:// on loopback in local dev unless headers simulate HTTP", async () => {
    const { ASSETS } = makeAssets();
    assert.equal(isPlainHttp(new Request("http://127.0.0.1:8787/")), false);
    const res = await worker.fetch(new Request("http://127.0.0.1:8787/?a=1", { headers: { "CF-Visitor": '{"scheme":"http"}' } }), { ASSETS });
    assert.equal(res.status, 301);
  });
});

describe("security header parity", () => {
  it("the redirect response carries all six _headers security headers with identical values", async () => {
    const { ASSETS } = makeAssets();
    const res = await worker.fetch(new Request("http://" + HOST + "/visit.html"), { ASSETS });
    const expected = headersFile();
    assert.equal(Object.keys(expected).length, 6);
    for (const [name, value] of Object.entries(expected)) {
      assert.equal(res.headers.get(name), value, name + " on the 301 redirect");
    }
  });

  it("SECURITY_HEADERS matches the _headers file exactly", () => {
    const expected = headersFile();
    const actual = Object.fromEntries(Object.entries(SECURITY_HEADERS).map(([k, v]) => [k.toLowerCase(), v]));
    assert.deepEqual(actual, expected);
  });

  it("wrangler config runs the worker first with the ASSETS binding, and src/ is not served", () => {
    const root = path.resolve(import.meta.dirname, "..");
    const cfg = fs.readFileSync(path.join(root, "wrangler.jsonc"), "utf8");
    assert.match(cfg, /"main":\s*"src\/worker\.mjs"/);
    assert.match(cfg, /"binding":\s*"ASSETS"/);
    assert.match(cfg, /"run_worker_first":\s*true/);
    assert.match(fs.readFileSync(path.join(root, ".assetsignore"), "utf8"), /^src\/$/m);
  });
});
