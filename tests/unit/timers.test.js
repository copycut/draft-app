import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newTimer,
  timerStart,
  timerPause,
  toggleTimer,
  timerRemaining,
  timerStatus,
} from "../../core/timers.js";

test("timerStatus walks idle -> running -> paused -> expired", () => {
  const t = newTimer(10);
  assert.equal(timerStatus(t, 0), "idle");
  timerStart(t, 0);
  assert.equal(timerStatus(t, 1000), "running");
  assert.equal(timerRemaining(t, 4000), 6);
  timerPause(t, 4000);
  assert.equal(timerStatus(t, 9000), "paused");
  toggleTimer(t, 9000);
  assert.equal(timerStatus(t, 20000), "expired");
  assert.equal(timerStatus(newTimer(0), 0), "expired");
});
