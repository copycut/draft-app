import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState } from "../../core/state.js";
import {
  statsFor,
  standings,
  roundGenerationStatus,
  generateRandomPairs,
  generateStandingsPairs,
  activePlayers,
  appendRound,
  dropPlayer,
  pendingMatchesOf,
} from "../../core/tournament.js";

const P = (id) => ({ id, name: id.toUpperCase(), deck: "d" });
const M = (id, round, p1, p2, result) => ({
  id,
  round,
  player1Id: p1,
  player2Id: p2,
  result,
});
function stateWith(players, matchLog, extra = {}) {
  return { ...emptyState(), players, matchLog, ...extra };
}

test("statsFor counts bye as a win and a draw as one point", () => {
  const s = stateWith(
    [P("a"), P("b")],
    [M("1", 1, "a", "b", "draw"), M("2", 2, "a", null, "a"), M("3", 3, "b", "a", "b")],
  );
  assert.deepEqual(statsFor(s, "a"), { wins: 1, draws: 1, losses: 1, points: 4 });
  assert.deepEqual(statsFor(s, "b"), { wins: 1, draws: 1, losses: 0, points: 4 });
});

test("head-to-head orders equal-point players", () => {
  const s = stateWith(
    [P("a"), P("b")],
    [M("1", 1, "a", "b", "b"), M("2", 2, "a", null, "a"), M("3", 3, "b", null, "b"), M("4", 4, "a", null, "a")],
  );
  // a: 2 byes = 6? a wins match 2 and 4 = 6; b: 1 + 3 = 6
  assert.equal(statsFor(s, "a").points, 6);
  assert.equal(statsFor(s, "b").points, 6);
  assert.deepEqual(standings(s).map((p) => p.id), ["b", "a"]);
});

test("roundGenerationStatus hints", () => {
  const s = stateWith([P("a")], [], { draftMode: 4 });
  assert.equal(
    roundGenerationStatus(s).hint,
    "Add exactly 4 players to start (currently 1).",
  );
  const ready = stateWith([P("a"), P("b"), P("c"), P("d")], [], { draftMode: 4 });
  assert.deepEqual(roundGenerationStatus(ready), {
    ok: true,
    hint: "Ready — generate round 1.",
  });
  const pending = stateWith(
    [P("a"), P("b"), P("c"), P("d")],
    [M("1", 1, "a", "b", null), M("2", 1, "c", "d", null)],
    { draftMode: 4, currentRound: 2 },
  );
  assert.deepEqual(roundGenerationStatus(pending), {
    ok: false,
    hint: "Enter results for round 1 before generating the next round.",
  });
  const few = stateWith(
    [{ ...P("a"), dropped: true }, { ...P("b"), dropped: true }, P("c")],
    [M("1", 1, "a", "b", "a")],
    { currentRound: 2 },
  );
  assert.deepEqual(roundGenerationStatus(few), {
    ok: false,
    hint: "Fewer than 2 players left — end the tournament.",
  });
});

function seeded(seed) {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

test("generateRandomPairs: 7 players -> 3 pairs + bye, all distinct", () => {
  const players = ["a", "b", "c", "d", "e", "f", "g"].map(P);
  const { pairs, bye } = generateRandomPairs(players, seeded(42));
  assert.equal(pairs.length, 3);
  assert.ok(bye);
  const ids = [...pairs.flat().map((p) => p.id), bye.id];
  assert.equal(new Set(ids).size, 7);
});

test("generateStandingsPairs avoids rematches", () => {
  const players = ["a", "b", "c", "d"].map(P);
  // All tied on 1 point in order a, b, c, d: naive adjacent pairing would
  // rematch a-b and c-d.
  const s = stateWith(players, [M("1", 1, "a", "b", "draw"), M("2", 1, "c", "d", "draw")], {
    currentRound: 2,
  });
  const { pairs, bye } = generateStandingsPairs(s, players);
  assert.equal(bye, null);
  const keys = pairs.map(([x, y]) => [x.id, y.id].sort().join(""));
  assert.equal(keys.length, 2);
  assert.ok(!keys.includes("ab") && !keys.includes("cd"), keys.join());
});

test("generateStandingsPairs gives bye to lowest-ranked player without a bye", () => {
  const players = ["a", "b", "c"].map(P);
  // Standings a(6), b(3, had bye), c(3, had bye): last is c but c already had
  // a bye, so the bye goes to a, the only one without.
  const log = [
    M("1", 1, "a", "b", "a"),
    M("2", 1, "c", null, "c"),
    M("3", 2, "a", "c", "a"),
    M("4", 2, "b", null, "b"),
  ];
  const s = stateWith(players, log, { currentRound: 3 });
  assert.equal(generateStandingsPairs(s, players).bye.id, "a");
  // Everyone has had a bye: falls back to the lowest-ranked player.
  const all = stateWith(players, [...log, M("5", 3, "a", null, "a")], { currentRound: 4 });
  assert.equal(generateStandingsPairs(all, players).bye.id, "c");
});

test("generateStandingsPairs excludes dropped players via activePlayers", () => {
  const players = [P("a"), P("b"), P("c"), { ...P("d"), dropped: true }];
  const s = stateWith(players, [M("1", 1, "a", "b", "a"), M("2", 1, "c", "d", "c")], {
    currentRound: 2,
  });
  const { pairs, bye } = generateStandingsPairs(s, activePlayers(s));
  const ids = [...pairs.flat().map((p) => p.id), bye?.id];
  assert.ok(!ids.includes("d"));
  assert.equal(pairs.length, 1);
  assert.ok(bye);
});

test("appendRound pushes entries and increments currentRound", () => {
  const s = stateWith([P("a"), P("b"), P("c")], []);
  let n = 0;
  appendRound(s, { pairs: [[P("a"), P("b")]], bye: P("c") }, () => `id${++n}`);
  assert.equal(s.currentRound, 2);
  assert.deepEqual(s.matchLog, [
    { id: "id1", round: 1, player1Id: "a", player2Id: "b", result: null },
    { id: "id2", round: 1, player1Id: "c", player2Id: null, result: "c" },
  ]);
});

test("dropPlayer forfeits only pending non-bye matches", () => {
  const s = stateWith(
    [P("a"), P("b"), P("c")],
    [
      M("1", 1, "a", "b", "a"),
      M("2", 2, "b", "c", null),
      M("3", 2, "a", null, "a"),
    ],
    { currentRound: 3 },
  );
  assert.equal(pendingMatchesOf(s, "b").length, 1);
  const forfeited = dropPlayer(s, "b");
  assert.equal(forfeited.length, 1);
  assert.equal(s.players[1].dropped, true);
  assert.equal(s.matchLog[1].result, "c");
  assert.equal(s.matchLog[1].forfeit, "b");
  assert.equal(s.matchLog[0].forfeit, undefined);
  assert.equal(s.matchLog[2].forfeit, undefined);
});
