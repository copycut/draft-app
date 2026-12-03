import {
  STORAGE_KEY,
  ROUND_SECONDS,
  emptyState,
  loadState,
  saveState,
  formatDateEU,
} from "./state.js";
import {
  PASS_DIRECTION,
  picksPerPack,
  currentPhaseDuration,
} from "./draft.js";
import {
  newTimer,
  timerRunning,
  timerRemaining,
  timerPause,
  toggleTimer,
  timerStatus,
} from "./timers.js";
import {
  playerById,
  matchById,
  draftStarted,
  activePlayers,
  hasAnyResult,
  roundGenerationStatus,
  generateRandomPairs,
  generateStandingsPairs,
  appendRound,
  pendingMatchesOf,
  newId,
  dropPlayer,
} from "./tournament.js";
import { render as renderPodium } from "./render/podium.js";
import { render as renderMatchLog } from "./render/match-log.js";
import { render as renderPlayersTable } from "./render/players-table.js";
import { render as renderAddPlayerForm } from "./render/add-player-form.js";
import { createSoundPlayer, unlockOnGesture } from "./sounds.js";
import { createTicker } from "./ticker.js";
import { createEventBus } from "./events.js";
import {
  bindText,
  setVisible,
  showScreen,
  setRootState,
  setActionDisabled,
  fillSlot,
  installActions,
  installForms,
} from "./dom.js";
import { confirmModal, askPlayerCount, modalActions } from "./modals.js";

let state = loadState();
let animatePodiumNextRender = false;
// Both countdowns live in state (`state.draftTimer`, `state.roundTimer`) so
// they survive reloads; the draft timer resets only when the phase changes.
let draftPhaseChanged = false;
let editingMatchId = null; // a locked match-log entry currently opened for correction
let pendingDeckColors = []; // deck colors picked in the add-player form

// Themes (and tests) listen to what the core does; see core/events.js.
const events = createEventBus();
const lastTick = { draft: null, round: null };

function emitScreenChange(from) {
  if (from !== state.screen) {
    events.emit("screen:changed", { from, to: state.screen });
  }
}

// Emits timer:started / timer:resumed / timer:paused for a user toggle.
function emitTimerToggle(name, timer, wasStarted, wasRunning) {
  lastTick[name] = timerRemaining(timer); // the current second isn't a tick
  if (wasRunning) events.emit("timer:paused", { timer: name });
  else {
    events.emit(wasStarted ? "timer:resumed" : "timer:started", {
      timer: name,
    });
  }
}

function timerFlags(timer) {
  return { started: timer.started, running: timerRunning(timer) };
}

function emitTick(name, timer) {
  const remaining = timerRemaining(timer);
  // Idle timers don't tick; an expired one gets its final 0.
  if (!timerRunning(timer) && remaining !== 0) return;
  if (remaining === lastTick[name]) return;
  lastTick[name] = remaining;
  events.emit("timer:tick", { timer: name, remaining });
}

// Default slot renderers: render(state, ctx) -> HTML string.
const renderers = {
  podium: renderPodium,
  "match-log": renderMatchLog,
  "players-table": renderPlayersTable,
  "add-player-form": renderAddPlayerForm,
};

// Created in boot() from the theme's sounds.
let sounds = null;

const ticker = createTicker({
  timers: () => ({ draft: state.draftTimer, round: state.roundTimer }),
  onRender() {
    renderDraftTimerDigits();
    renderRoundTimerDigits();
    emitTick("draft", state.draftTimer);
    emitTick("round", state.roundTimer);
  },
  onExpire(name) {
    saveState(state);
    soundGate?.setPrompt(anyTimerRunning());
    if (name === "draft") renderDraftTimerButton();
    else renderRoundTimerButton();
    events.emit("timer:expired", { timer: name });
  },
});
// The "Tap to enable sound" bar, set up in boot().
let soundGate = null;

function anyTimerRunning() {
  return timerRunning(state.draftTimer) || timerRunning(state.roundTimer);
}

// Every timer change goes through here: the ticker follows the timers, and
// so does the sound bar.
function syncTicker() {
  ticker.sync();
  soundGate?.setPrompt(anyTimerRunning());
}

// ---- Rendering ----

function renderAll() {
  renderScreens();
  renderDraftScreen();
  renderSlots();
  renderTournamentHooks();
  renderPairingControls();
}

function slotContext() {
  return {
    editingMatchId,
    animatePodium: animatePodiumNextRender,
    pendingDeckColors: [...pendingDeckColors],
  };
}

function renderSlot(name, ctx = slotContext()) {
  fillSlot(name, renderers[name](state, ctx));
}

function renderSlots() {
  const ctx = slotContext();
  animatePodiumNextRender = false;
  for (const name of Object.keys(renderers)) renderSlot(name, ctx);
}

function renderTournamentHooks() {
  bindText("tournament-date", state.tournamentDate || "");
  setVisible("has-standings", state.players.length > 0 && hasAnyResult(state));
  setVisible("has-match-log", state.matchLog.length > 0 && !state.ended);
  setVisible("roster-open", !draftStarted(state));
}

function renderPairingControls() {
  setVisible("not-ended", !state.ended);
  // Latest generated round; kept after the tournament ends.
  bindText("current-round", draftStarted(state) ? state.currentRound - 1 : "");
  // Set before the early return, so an ended tournament never keeps
  // <html data-round-timer="running">.
  setRootState({ "round-timer": timerStatus(state.roundTimer) });
  if (state.ended) return;

  const status = roundGenerationStatus(state);
  setActionDisabled("end-tournament", !draftStarted(state));
  setActionDisabled("generate-round", !status.ok);
  bindText("pairing-hint", status.hint);

  renderRoundTimerDigits();
  renderRoundTimerButton();
}

// ---- Round timer ----

function resetRoundTimer() {
  state.roundTimer = newTimer(ROUND_SECONDS);
  renderRoundTimerDigits();
  renderRoundTimerButton();
  syncTicker();
}

function renderRoundTimerDigits() {
  const remaining = timerRemaining(state.roundTimer);
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  bindText("round-timer", `${minutes}:${String(seconds).padStart(2, "0")}`);
  setRootState({ "round-timer": timerStatus(state.roundTimer) });
}

function renderRoundTimerButton() {
  bindText("round-timer-label", timerButtonLabel(state.roundTimer));
  setActionDisabled(
    "toggle-round-timer",
    timerRemaining(state.roundTimer) <= 0,
  );
  setRootState({ "round-timer": timerStatus(state.roundTimer) });
}

function timerButtonLabel(timer) {
  if (!timer.started) return "Start";
  return timerRunning(timer) ? "Pause" : "Resume";
}

function onRoundTimerBtnClick() {
  sounds.unlock(); // retries any sound the first tap failed to unlock
  const { started, running } = timerFlags(state.roundTimer);
  toggleTimer(state.roundTimer);
  saveState(state);
  renderRoundTimerButton();
  syncTicker();
  emitTimerToggle("round", state.roundTimer, started, running);
}

function renderScreens() {
  showScreen(state.screen);
  setRootState({
    screen: state.screen,
    "draft-phase": state.screen === "draft" ? state.draft.phase : null,
    ended: state.ended ? "" : null,
  });

  if (state.screen !== "draft" && timerRunning(state.draftTimer)) {
    timerPause(state.draftTimer);
    saveState(state);
    syncTicker();
    renderDraftTimerButton();
  }
}

function renderDraftScreen() {
  if (state.screen !== "draft") return;

  const { pack, pick, phase } = state.draft;
  const totalPicks = picksPerPack(state.draftMode);
  bindText(
    "draft-pack-pick",
    phase === "pick"
      ? `Pack ${pack} · Pick ${pick} / ${totalPicks}`
      : `Pack ${pack} · Review`,
  );
  bindText(
    "draft-phase-label",
    phase === "pick" ? PASS_DIRECTION[pack] : "Review your pack",
  );

  let advanceLabel;
  if (phase === "pick" && pick < totalPicks) {
    advanceLabel = "Next Pick";
  } else if (phase === "pick") {
    advanceLabel = "Start Review";
  } else if (pack < 3) {
    advanceLabel = `Start Pack ${pack + 1}`;
  } else {
    advanceLabel = "Start Tournament";
  }
  bindText("draft-advance-label", advanceLabel);

  if (draftPhaseChanged) {
    draftPhaseChanged = false;
    resetDraftPhaseTimer();
  }

  renderDraftTimerDigits();
  renderDraftTimerButton();
}

// ---- Draft phase timer ----

function resetDraftPhaseTimer() {
  state.draftTimer = newTimer(
    currentPhaseDuration(state.draft, state.draftMode),
  );
  saveState(state);
  renderDraftTimerDigits();
  syncTicker();
}

function renderDraftTimerDigits() {
  bindText("draft-timer", timerRemaining(state.draftTimer));
  setRootState({ "draft-timer": timerStatus(state.draftTimer) });
}

function renderDraftTimerButton() {
  bindText("draft-timer-label", timerButtonLabel(state.draftTimer));
  setActionDisabled("toggle-draft-timer", timerRemaining(state.draftTimer) <= 0);
  setRootState({ "draft-timer": timerStatus(state.draftTimer) });
}

function onDraftTimerBtnClick() {
  sounds.unlock(); // retries any sound the first tap failed to unlock
  const { started, running } = timerFlags(state.draftTimer);
  toggleTimer(state.draftTimer);
  saveState(state);
  renderDraftTimerButton();
  syncTicker();
  emitTimerToggle("draft", state.draftTimer, started, running);
}

function onDraftAdvanceClick() {
  const d = state.draft;
  const fromScreen = state.screen;
  if (d.phase === "pick" && d.pick < picksPerPack(state.draftMode)) {
    d.pick += 1;
  } else if (d.phase === "pick") {
    d.phase = "review";
  } else if (d.pack < 3) {
    d.pack += 1;
    d.pick = 1;
    d.phase = "pick";
  } else {
    state.screen = "tournament";
  }
  draftPhaseChanged = true;
  saveState(state);
  renderAll();
  emitScreenChange(fromScreen);
  if (state.screen === "draft") {
    events.emit("draft:phase-changed", { ...state.draft });
  }
}

async function onSkipDraftClick() {
  const ok = await confirmModal(
    "Skip the pick timer and jump straight to the tournament screen?",
  );
  if (!ok) return;
  const from = state.screen;
  state.screen = "tournament";
  saveState(state);
  renderAll();
  emitScreenChange(from);
}

function onSelectPlayerCountClick(mode) {
  const from = state.screen;
  state.draftMode = mode;
  state.screen = "draft";
  state.draft = { pack: 1, pick: 1, phase: "pick" };
  state.tournamentDate = formatDateEU(new Date());
  draftPhaseChanged = true;
  saveState(state);
  renderAll();
  emitScreenChange(from);
  events.emit("draft:phase-changed", { ...state.draft });
}

async function onOpenCustomCountClick() {
  const count = await askPlayerCount();
  if (count !== null) onSelectPlayerCountClick(count);
}

// ---- Event handlers ----

function onSetResultClick(el) {
  const entry = matchById(state, el.dataset.match);
  if (!entry) return;
  const result = el.dataset.result;
  const previous = entry.result ?? null;

  if (entry.id === editingMatchId) {
    // Correcting a locked result: always set it (never back to pending,
    // which would leave a finished round incomplete) and close the editor.
    entry.result = result;
    delete entry.forfeit;
    editingMatchId = null;
  } else {
    entry.result = entry.result === result ? null : result;
  }

  saveState(state);
  renderAll();
  events.emit("result:changed", {
    matchId: entry.id,
    result: entry.result,
    previous,
  });
}

function onEditResultClick(el) {
  editingMatchId = el.dataset.match;
  renderSlot("match-log");
}

function onCancelEditResultClick() {
  editingMatchId = null;
  renderSlot("match-log");
}

async function onDropPlayerClick(el) {
  if (!draftStarted(state) || state.ended) return;

  const playerId = el.dataset.player;
  const player = playerById(state, playerId);
  if (!player || player.dropped) return;

  const pending = pendingMatchesOf(state, playerId);
  const forfeitText = pending
    .map((m) => {
      const opponent = playerById(
        state,
        m.player1Id === playerId ? m.player2Id : m.player1Id,
      );
      return ` Their unfinished round ${m.round} match counts as a win for ${opponent ? opponent.name : "their opponent"}.`;
    })
    .join("");

  const ok = await confirmModal(
    `Drop ${player.name}? They keep their record but won't be paired again.${forfeitText}`,
  );
  if (!ok || state.ended || !playerById(state, playerId)) return;
  dropPlayer(state, playerId);
  saveState(state);
  renderAll();
  events.emit("player:dropped", { playerId });
}

async function onDeletePlayerClick(el) {
  if (draftStarted(state)) return;

  const playerId = el.dataset.player;
  const player = playerById(state, playerId);
  if (!player) return;

  if (!(await confirmModal(`Remove ${player.name} (${player.deck})?`))) return;
  state.players = state.players.filter((p) => p.id !== playerId);
  saveState(state);
  renderAll();
  events.emit("player:deleted", { playerId });
}

function onAddPlayerSubmit(form) {
  if (draftStarted(state)) return;

  const nameInput = form.elements.namedItem("player-name");
  const deckInput = form.elements.namedItem("deck-name");
  const name = nameInput.value.trim();
  const deck = deckInput.value.trim();
  if (!name || !deck) return;

  const playerId = newId();
  state.players.push({
    id: playerId,
    name,
    deck,
    colors: [...pendingDeckColors],
  });

  form.reset();
  pendingDeckColors = [];

  saveState(state);
  renderAll();
  events.emit("player:added", { playerId });
}

function onToggleDeckColorClick(el) {
  const color = el.dataset.color;
  const index = pendingDeckColors.indexOf(color);
  if (index === -1) {
    pendingDeckColors.push(color);
  } else {
    pendingDeckColors.splice(index, 1);
  }
  renderSlot("add-player-form");
}

function onGenerateRoundClick() {
  if (state.ended) return;
  if (!roundGenerationStatus(state).ok) return;

  const players = activePlayers(state);
  const generated =
    state.currentRound === 1
      ? generateRandomPairs(players)
      : generateStandingsPairs(state, players);

  appendRound(state, generated);
  editingMatchId = null;
  resetRoundTimer();

  saveState(state);
  animatePodiumNextRender = true;
  renderAll();
  events.emit("round:generated", {
    round: state.currentRound - 1,
    pairs: generated.pairs.map(([p1, p2]) => [p1.id, p2.id]),
    bye: generated.bye ? generated.bye.id : null,
  });
}

async function onEndTournamentClick() {
  if (!draftStarted(state) || state.ended) return;

  const ok = await confirmModal(
    "End the tournament now? Standings will be final and no more rounds can be generated.",
  );
  if (!ok || state.ended) return;
  state.ended = true;
  if (timerRunning(state.roundTimer)) timerPause(state.roundTimer);
  syncTicker();
  saveState(state);
  animatePodiumNextRender = true;
  renderAll();
  events.emit("tournament:ended");
}

// ---- Clear data ----

async function onClearDataClick() {
  const ok = await confirmModal(
    "Clear all draft night data? This cannot be undone.",
  );
  if (!ok) return;
  const from = state.screen;
  localStorage.removeItem(STORAGE_KEY);
  state = emptyState();
  draftPhaseChanged = true;
  editingMatchId = null;
  syncTicker();
  renderAll();
  emitScreenChange(from);
  events.emit("data:cleared");
}

// ---- Boot ----

let booted = false;

// Starts the app on the current page with a theme module (see
// themes/index.js for its shape). Call once.
export function boot(theme) {
  if (booted) throw new Error("boot() was already called");
  booted = true;

  for (const [slot, render] of Object.entries(theme.renderers ?? {})) {
    if (Object.hasOwn(renderers, slot)) renderers[slot] = render;
    else console.warn(`Unknown slot renderer "${slot}"`);
  }
  sounds = createSoundPlayer(theme.sounds ?? []);

  installForms({ "add-player": onAddPlayerSubmit });
  installActions(
    {
      "select-count": (el) => onSelectPlayerCountClick(Number(el.dataset.count)),
      "open-custom-count": onOpenCustomCountClick,
      "toggle-draft-timer": onDraftTimerBtnClick,
      "advance-draft": onDraftAdvanceClick,
      "skip-draft": onSkipDraftClick,
      "generate-round": onGenerateRoundClick,
      "toggle-round-timer": onRoundTimerBtnClick,
      "end-tournament": onEndTournamentClick,
      "clear-data": onClearDataClick,
      // Handled by core/sw-client.js's own listener (works even if boot
      // failed); listed so the dispatcher knows the action.
      "apply-update": () => {},
      "set-result": onSetResultClick,
      "edit-result": onEditResultClick,
      "cancel-edit-result": onCancelEditResultClick,
      "drop-player": onDropPlayerClick,
      "delete-player": onDeletePlayerClick,
      "toggle-deck-color": onToggleDeckColorClick,
      ...modalActions,
    },
    // iOS only lets audio play after a user gesture: the first tap on any
    // core control unlocks the theme's sounds.
    { onFirstAction: () => sounds.unlock() },
  );

  renderAll();
  // Before the ticker starts, so the theme hears every timer event.
  theme.init?.({
    events,
    sounds: { play: sounds.play, onFirstUnlock: sounds.onFirstUnlock },
    getState: () => structuredClone(state),
  });
  syncTicker(); // resumes a round timer that was running before a reload
  // A timer still running after a reload (theme switch, update) would ring
  // silently on iOS until someone taps: ask for that tap.
  soundGate = unlockOnGesture(sounds, { prompt: anyTimerRunning() });
}
