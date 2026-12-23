// Byte-range support (fix/video-range-requests): the hero video must be seekable.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import worker, { parseRange } from "../src/worker.mjs";

const HOST = "tbc-website.jacobreese95.workers.dev";
const DATA = Uint8Array.from({ length: 1000 }, (_, i) => i % 256);

function env(status = 200, extra = {}) {
  const seen = [];
  return {
    seen,
    ASSETS: {
      async fetch(req) {
        seen.push({ range: req.headers.get("range"), ifRange: req.headers.get("if-range") });
        if (status !== 200) return new Response(null, { status, headers: { Location: "/x" } });
        return new Response(DATA, { status: 200, headers: { "Content-Type": "video/mp4", ETag: '"abc"', "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff", ...extra } });
      },
    },
  };
}
const get = (headers = {}, method = "GET") => new Request("https://" + HOST + "/welcome.mp4", { method, headers });

describe("parseRange", () => {
  it("parses bounded, open-ended and suffix ranges", () => {
    assert.deepEqual(parseRange("bytes=0-1023", 5000), { start: 0, end: 1023 });
    assert.deepEqual(parseRange("bytes=100-", 1000), { start: 100, end: 999 });
    assert.deepEqual(parseRange("bytes=-500", 1000), { start: 500, end: 999 });
    assert.deepEqual(parseRange("bytes=-5000", 1000), { start: 0, end: 999 });
    assert.deepEqual(parseRange("bytes=900-5000", 1000), { start: 900, end: 999 });
  });
  it("flags unsatisfiable ranges and ignores unsupported ones", () => {
    assert.deepEqual(parseRange("bytes=1000-", 1000), { unsatisfiable: true });
    assert.deepEqual(parseRange("bytes=5-2", 1000), { unsatisfiable: true });
    assert.equal(parseRange("bytes=0-1,5-6", 1000), null);
    assert.equal(parseRange("items=0-1", 1000), null);
  });
});

describe("Worker byte ranges", () => {
  it("returns 206 with Content-Range for a bounded range, keeping asset headers", async () => {
    const e = env();
    const res = await worker.fetch(get({ Range: "bytes=0-1023" }), e);
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("content-range"), "bytes 0-999/1000");
    assert.equal(res.headers.get("content-length"), "1000");
    assert.equal(res.headers.get("accept-ranges"), "bytes");
    assert.equal(res.headers.get("content-type"), "video/mp4");
    assert.equal(res.headers.get("cache-control"), "public, max-age=86400");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal((await res.arrayBuffer()).byteLength, 1000);
    assert.equal(e.seen[0].range, null, "Range stripped before asking assets");
  });

  it("returns the right bytes for a middle range and a suffix range", async () => {
    let res = await worker.fetch(get({ Range: "bytes=10-19" }), env());
    assert.equal(res.headers.get("content-range"), "bytes 10-19/1000");
    assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [...DATA.slice(10, 20)]);
    res = await worker.fetch(get({ Range: "bytes=-5" }), env());
    assert.equal(res.headers.get("content-range"), "bytes 995-999/1000");
    assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [...DATA.slice(995)]);
  });

  it("returns 416 for an unsatisfiable range", async () => {
    const res = await worker.fetch(get({ Range: "bytes=5000-" }), env());
    assert.equal(res.status, 416);
    assert.equal(res.headers.get("content-range"), "bytes */1000");
  });

  it("returns the full 200 when there is no Range, or the range is a multi-range", async () => {
    let res = await worker.fetch(get(), env());
    assert.equal(res.status, 200);
    assert.equal((await res.arrayBuffer()).byteLength, 1000);
    res = await worker.fetch(get({ Range: "bytes=0-1,5-6" }), env());
    assert.equal(res.status, 200);
    assert.equal((await res.arrayBuffer()).byteLength, 1000);
  });

  it("ignores the range when If-Range does not match the ETag", async () => {
    const res = await worker.fetch(get({ Range: "bytes=0-9", "If-Range": '"old"' }), env());
    assert.equal(res.status, 200);
    const ok = await worker.fetch(get({ Range: "bytes=0-9", "If-Range": '"abc"' }), env());
    assert.equal(ok.status, 206);
  });

  it("passes non-200 asset responses through unchanged", async () => {
    const res = await worker.fetch(get({ Range: "bytes=0-9" }), env(307));
    assert.equal(res.status, 307);
  });

  it("does not slice HEAD requests", async () => {
    const e = env();
    await worker.fetch(get({ Range: "bytes=0-9" }, "HEAD"), e);
    assert.equal(e.seen[0].range, "bytes=0-9");
  });
});
