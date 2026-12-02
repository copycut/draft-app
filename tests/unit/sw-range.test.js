import { test } from "node:test";
import assert from "node:assert/strict";
import "../../sw-range.js";

const rangeResponse = globalThis.rangeResponse;
const make = () =>
  new Response("0123456789", { headers: { "Content-Type": "audio/mpeg" } });

test("rangeResponse is exposed on globalThis", () => {
  assert.equal(typeof rangeResponse, "function");
});

test("bytes=2-5 returns the slice", async () => {
  const r = await rangeResponse(make(), "bytes=2-5");
  assert.equal(r.status, 206);
  assert.equal(await r.text(), "2345");
  assert.equal(r.headers.get("Content-Range"), "bytes 2-5/10");
  assert.equal(r.headers.get("Content-Length"), "4");
});

test("bytes=7- returns the tail", async () => {
  const r = await rangeResponse(make(), "bytes=7-");
  assert.equal(r.status, 206);
  assert.equal(await r.text(), "789");
  assert.equal(r.headers.get("Content-Range"), "bytes 7-9/10");
});

test("bytes=0- returns the whole body as 206", async () => {
  const r = await rangeResponse(make(), "bytes=0-");
  assert.equal(r.status, 206);
  assert.equal(await r.text(), "0123456789");
  assert.equal(r.headers.get("Content-Range"), "bytes 0-9/10");
});

test("unsatisfiable range returns 416", async () => {
  const r = await rangeResponse(make(), "bytes=20-");
  assert.equal(r.status, 416);
  assert.equal(r.headers.get("Content-Range"), "bytes */10");
});

test("preserves Content-Type", async () => {
  const r = await rangeResponse(make(), "bytes=2-5");
  assert.equal(r.headers.get("Content-Type"), "audio/mpeg");
});
