import { test } from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../../core/events.js";

test("subscribers receive the emitted payload", () => {
  const bus = createEventBus();
  const seen = [];
  bus.on("timer:started", (p) => seen.push(p));
  bus.emit("timer:started", { timer: "draft" });
  assert.deepEqual(seen, [{ timer: "draft" }]);
});

test("payload defaults to an empty object", () => {
  const bus = createEventBus();
  let got;
  bus.on("data:cleared", (p) => (got = p));
  bus.emit("data:cleared");
  assert.deepEqual(got, {});
});

test("unsubscribe stops delivery", () => {
  const bus = createEventBus();
  let n = 0;
  const off = bus.on("a", () => (n += 1));
  bus.emit("a");
  off();
  bus.emit("a");
  assert.equal(n, 1);
  const fn = () => (n += 10);
  bus.on("a", fn);
  bus.off("a", fn);
  bus.emit("a");
  assert.equal(n, 1);
});

test("a throwing subscriber does not block the next one", () => {
  const bus = createEventBus();
  const original = console.error;
  console.error = () => {};
  try {
    let ran = false;
    bus.on("a", () => {
      throw new Error("boom");
    });
    bus.on("a", () => (ran = true));
    bus.emit("a");
    assert.equal(ran, true);
  } finally {
    console.error = original;
  }
});
