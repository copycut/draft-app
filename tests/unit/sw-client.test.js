import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldRegister } from "../../core/sw-client.js";

test("shouldRegister skips localhost unless forced", () => {
  assert.equal(shouldRegister("localhost", false), false);
  assert.equal(shouldRegister("127.0.0.1", false), false);
  assert.equal(shouldRegister("localhost", true), true);
  assert.equal(shouldRegister("copycut.github.io", false), true);
});
