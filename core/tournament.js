export { cardsPerPick, picksPerPack, currentPhaseDuration } from "./draft.js";

export function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function playerById(state, id) {
  return state.players.find((p) => p.id === id);
}

export function matchById(state, id) {
  return state.matchLog.find((m) => m.id === id);
}

export function draftStarted(state) {
  return state.matchLog.length > 0;
}

// Players still taking part — dropped players keep their record and rank
// but are never paired again.
export function activePlayers(state) {
  return state.players.filter((p) => !p.dropped);
}

export function statsFor(state, playerId) {
  let wins = 0;
  let draws = 0;
  let losses = 0;

  state.matchLog.forEach((entry) => {
    if (entry.result == null) return;
    const isP1 = entry.player1Id === playerId;
    const isP2 = entry.player2Id === playerId;
    if (!isP1 && !isP2) return;

    if (entry.result === "draw") {
      draws += 1;
    } else if (entry.result === playerId) {
      wins += 1;
    } else {
      losses += 1;
    }
  });

  return { wins, draws, losses, points: wins * 3 + draws };
}

export function hasAnyResult(state) {
  return state.matchLog.some((entry) => entry.result != null);
}

export function compareByStanding(state) {
  return (a, b) => {
    const pointsDiff =
      statsFor(state, b.id).points - statsFor(state, a.id).points;
    if (pointsDiff !== 0) return pointsDiff;

    const headToHead = state.matchLog.find(
      (m) =>
        (m.player1Id === a.id && m.player2Id === b.id) ||
        (m.player1Id === b.id && m.player2Id === a.id),
    );
    if (headToHead && headToHead.result === a.id) return -1;
    if (headToHead && headToHead.result === b.id) return 1;

    return 0;
  };
}

export function standings(state) {
  return [...state.players].sort(compareByStanding(state));
}

export function latestRoundComplete(state) {
  const latestRound = state.currentRound - 1;
  if (latestRound < 1) return true;
  return state.matchLog
    .filter((entry) => entry.round === latestRound)
    .every((entry) => entry.result != null);
}

// Whether the next round can be generated, and the hint explaining why not.
export function roundGenerationStatus(state) {
  if (!draftStarted(state)) {
    const count = state.players.length;
    if (count !== state.draftMode) {
      return {
        ok: false,
        hint: `Add exactly ${state.draftMode} players to start (currently ${count}).`,
      };
    }
  } else if (activePlayers(state).length < 2) {
    return {
      ok: false,
      hint: "Fewer than 2 players left — end the tournament.",
    };
  }
  if (!latestRoundComplete(state)) {
    return {
      ok: false,
      hint: `Enter results for round ${state.currentRound - 1} before generating the next round.`,
    };
  }
  return { ok: true, hint: `Ready — generate round ${state.currentRound}.` };
}

function hasHadBye(playerId, matchLog) {
  return matchLog.some((m) => m.player1Id === playerId && m.player2Id == null);
}

function pairKey(id1, id2) {
  return [id1, id2].sort().join("::");
}

function chunkIntoPairs(list) {
  const pairs = [];
  for (let i = 0; i < list.length; i += 2) {
    pairs.push([list[i], list[i + 1]]);
  }
  return pairs;
}

export function generateRandomPairs(players, random = Math.random) {
  const pool = [...players];
  let bye = null;
  if (pool.length % 2 === 1) {
    const index = Math.floor(random() * pool.length);
    bye = pool.splice(index, 1)[0];
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return { pairs: chunkIntoPairs(pool), bye };
}

export function generateStandingsPairs(state, players) {
  const matchLog = state.matchLog;
  const played = new Set(
    matchLog.map((m) => pairKey(m.player1Id, m.player2Id)),
  );
  const sorted = [...players].sort(compareByStanding(state));

  let bye = null;
  if (sorted.length % 2 === 1) {
    const withoutBye = sorted.filter((p) => !hasHadBye(p.id, matchLog));
    const byeCandidates = withoutBye.length > 0 ? withoutBye : sorted;
    bye = byeCandidates[byeCandidates.length - 1];
  }

  const unpaired = sorted.filter((p) => p !== bye);
  const pairs = [];

  while (unpaired.length > 0) {
    const p1 = unpaired.shift();
    let idx = unpaired.findIndex((p2) => !played.has(pairKey(p1.id, p2.id)));
    if (idx === -1) idx = 0;
    const p2 = unpaired.splice(idx, 1)[0];
    pairs.push([p1, p2]);
  }

  return { pairs, bye };
}

// Adds the generated pairings to the match log as the current round and
// advances `currentRound`.
export function appendRound(state, { pairs, bye }, makeId = newId) {
  const round = state.currentRound;
  pairs.forEach(([p1, p2]) => {
    state.matchLog.push({
      id: makeId(),
      round,
      player1Id: p1.id,
      player2Id: p2.id,
      result: null,
    });
  });
  if (bye) {
    state.matchLog.push({
      id: makeId(),
      round,
      player1Id: bye.id,
      player2Id: null,
      result: bye.id,
    });
  }
  state.currentRound += 1;
}

// Unfinished, non-bye matches the player is part of.
export function pendingMatchesOf(state, playerId) {
  return state.matchLog.filter(
    (m) =>
      m.result == null &&
      m.player2Id != null &&
      (m.player1Id === playerId || m.player2Id === playerId),
  );
}

// Marks the player dropped and forfeits their pending matches to the
// opponent. Returns the forfeited matches.
export function dropPlayer(state, playerId) {
  const player = playerById(state, playerId);
  if (!player) return [];
  const pending = pendingMatchesOf(state, playerId);
  player.dropped = true;
  pending.forEach((m) => {
    m.result = m.player1Id === playerId ? m.player2Id : m.player1Id;
    m.forfeit = playerId;
  });
  return pending;
}
