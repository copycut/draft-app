import { test } from "node:test";
import assert from "node:assert/strict";
import { currentPhaseDuration } from "../../core/draft.js";
import {
  emptyState,
  normalizeState,
  loadState,
  saveState,
  formatDateEU,
  STORAGE_KEY,
} from "../../core/state.js";

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
  };
}

test("emptyState shape", () => {
  const s = emptyState();
  assert.deepEqual(s.players, []);
  assert.deepEqual(s.matchLog, []);
  assert.equal(s.currentRound, 1);
  assert.equal(s.ended, false);
  assert.equal(s.screen, "select");
  assert.equal(s.draftMode, 8);
  assert.deepEqual(s.draft, { pack: 1, pick: 1, phase: "pick" });
  assert.equal(s.tournamentDate, null);
  assert.deepEqual(s.roundTimer, { started: false, endsAt: null, remaining: 3000 });
  assert.deepEqual(s.draftTimer, { started: false, endsAt: null, remaining: 60 });
});

test("normalizeState(null) is the empty state", () => {
  assert.deepEqual(normalizeState(null), emptyState());
});

test("normalizeState repairs invalid fields", () => {
  const s = normalizeState({ draftMode: 13, screen: "bogus" });
  assert.equal(s.draftMode, 8);
  assert.equal(s.screen, "select");
});

test("normalizeState expires a round timer whose deadline passed", () => {
  const s = normalizeState(
    { roundTimer: { started: true, endsAt: 1000, remaining: 500 } },
    2000,
  );
  assert.deepEqual(s.roundTimer, { endsAt: null, remaining: 0, started: true });
});

test("normalizeState gives an old state without draftTimer a fresh timer for its phase", () => {
  const s = normalizeState({ draft: { pack: 1, pick: 1, phase: "pick" }, draftMode: 8 });
  assert.deepEqual(s.draftTimer, { started: false, endsAt: null, remaining: 60 });
  const r = normalizeState({ draft: { pack: 2, pick: 3, phase: "review" } });
  assert.equal(r.draftTimer.remaining, currentPhaseDuration(r.draft, r.draftMode));
  assert.equal(r.draftTimer.started, false);
});

test("normalizeState keeps a saved paused draftTimer", () => {
  const s = normalizeState({ draftTimer: { started: true, endsAt: null, remaining: 42 } });
  assert.deepEqual(s.draftTimer, { started: true, endsAt: null, remaining: 42 });
});

test("normalizeState preserves unknown player and match fields", () => {
  const s = normalizeState({
    players: [{ id: "a", name: "A", deck: "d", dropped: true, colors: ["W"] }],
    matchLog: [{ id: "m", round: 1, player1Id: "a", player2Id: "b", result: "b", forfeit: "a" }],
  });
  assert.equal(s.players[0].dropped, true);
  assert.deepEqual(s.players[0].colors, ["W"]);
  assert.equal(s.matchLog[0].forfeit, "a");
});

test("loadState with invalid JSON returns the empty state", () => {
  const storage = fakeStorage({ [STORAGE_KEY]: "{nope" });
  assert.deepEqual(loadState(storage), emptyState());
  assert.deepEqual(loadState(fakeStorage()), emptyState());
});

test("saveState then loadState round-trips", () => {
  const storage = fakeStorage();
  const s = emptyState();
  s.currentRound = 3;
  saveState(s, storage);
  assert.equal(loadState(storage).currentRound, 3);
});

test("formatDateEU", () => {
  assert.equal(formatDateEU(new Date(2026, 0, 5)), "05/01/2026");
});
