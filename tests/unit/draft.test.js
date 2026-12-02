import { test } from "node:test";
import assert from "node:assert/strict";
import {
  picksPerPack,
  cardsPerPick,
  currentPhaseDuration,
} from "../../core/draft.js";

test("picksPerPack depends on cards per pick", () => {
  assert.equal(cardsPerPick(6), 2);
  assert.equal(cardsPerPick(7), 1);
  assert.equal(picksPerPack(6), 7);
  assert.equal(picksPerPack(7), 14);
});

test("currentPhaseDuration follows the pick table", () => {
  assert.equal(currentPhaseDuration({ pack: 1, pick: 1, phase: "pick" }, 8), 60);
  assert.equal(currentPhaseDuration({ pack: 1, pick: 3, phase: "pick" }, 8), 50);
  assert.equal(currentPhaseDuration({ pack: 1, pick: 4, phase: "pick" }, 8), 40);
});

test("currentPhaseDuration for pick and review phases", () => {
  assert.equal(
    currentPhaseDuration({ pack: 1, pick: 2, phase: "pick" }, 4),
    50,
  );
  assert.equal(
    currentPhaseDuration({ pack: 3, pick: 1, phase: "review" }, 8),
    60,
  );
});
