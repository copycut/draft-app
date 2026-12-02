import { newTimer, normalizeTimer } from "./timers.js";
import { currentPhaseDuration } from "./draft.js";

export { PICK_SECONDS, REVIEW_SECONDS, PASS_DIRECTION } from "./draft.js";

export const STORAGE_KEY = "mtg-draft-night";
export const ROUND_SECONDS = 50 * 60;

export function emptyState() {
  const draft = { pack: 1, pick: 1, phase: "pick" };
  return {
    players: [],
    matchLog: [],
    currentRound: 1,
    ended: false,
    screen: "select",
    draftMode: 8,
    draft,
    tournamentDate: null,
    roundTimer: newTimer(ROUND_SECONDS),
    draftTimer: newTimer(currentPhaseDuration(draft, 8)),
  };
}

export function formatDateEU(date) {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()}`;
}

function normalizeDraft(draft) {
  const pack = [1, 2, 3].includes(draft?.pack) ? draft.pack : 1;
  const pick =
    draft &&
    Number.isInteger(draft.pick) &&
    draft.pick >= 1 &&
    draft.pick <= 15
      ? draft.pick
      : 1;
  const phase =
    draft && (draft.phase === "pick" || draft.phase === "review")
      ? draft.phase
      : "pick";
  return { pack, pick, phase };
}

// Turns whatever was parsed from storage into a valid state. Unknown extra
// fields on players and matches are kept as-is.
export function normalizeState(parsed, now = Date.now()) {
  if (!parsed || typeof parsed !== "object") return emptyState();
  const draftMode =
    Number.isInteger(parsed.draftMode) &&
    parsed.draftMode >= 2 &&
    parsed.draftMode <= 12
      ? parsed.draftMode
      : 8;
  const draft = normalizeDraft(parsed.draft);
  return {
    players: parsed.players || [],
    matchLog: parsed.matchLog || [],
    currentRound: parsed.currentRound || 1,
    ended: parsed.ended || false,
    screen: ["select", "draft", "tournament"].includes(parsed.screen)
      ? parsed.screen
      : "select",
    draftMode,
    draft,
    tournamentDate:
      typeof parsed.tournamentDate === "string" ? parsed.tournamentDate : null,
    roundTimer: normalizeTimer(parsed.roundTimer, ROUND_SECONDS, now),
    draftTimer: normalizeTimer(
      parsed.draftTimer,
      currentPhaseDuration(draft, draftMode),
      now,
    ),
  };
}

export function loadState(storage = localStorage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return emptyState();
  try {
    return normalizeState(JSON.parse(raw));
  } catch (e) {
    return emptyState();
  }
}

export function saveState(state, storage = localStorage) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}
