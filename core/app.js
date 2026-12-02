import {
  STORAGE_KEY,
  THEME_STORAGE_KEY,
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
import { createSoundPlayer } from "./sounds.js";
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
import { applyUpdate } from "./sw-client.js";

let state = loadState();
let animatePodiumNextRender = false;
// The draft timer lives in memory only (a reload restarts the current
// pick/review phase); the round timer lives in `state.roundTimer` so it
// survives reloads.
let draftTimer = newTimer(0);
let draftPhaseChanged = true;
let editingMatchId = null; // a locked match-log entry currently opened for correction
let starfield = null;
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

const SOUND_FILES = {
  defaultBell: "sounds/default-theme-bell.mp3",
  lcarsSelected: "sounds/LCARS-theme-selected.mp3",
  lcarsBellSequence: [
    "sounds/LCARS sounds/hailalert_1.mp3",
    "sounds/LCARS sounds/hailalert_2.mp3",
    "sounds/LCARS sounds/hailbeep2_clean.mp3",
    "sounds/LCARS sounds/hailbeep3_clean.mp3",
    "sounds/LCARS sounds/hailbeep4_clean.mp3",
    "sounds/LCARS sounds/hailbeep_5.mp3",
    "sounds/LCARS sounds/hailbeep_clean.mp3",
    "sounds/LCARS sounds/tos_com_beep_1.mp3",
  ],
};
const sounds = createSoundPlayer([
  SOUND_FILES.defaultBell,
  SOUND_FILES.lcarsSelected,
  ...SOUND_FILES.lcarsBellSequence,
]);
let lcarsBellIndex = 0;

function playBellSound() {
  const isLcars = document.documentElement.dataset.theme === "lcars";
  if (isLcars) {
    const sequence = SOUND_FILES.lcarsBellSequence;
    const path = sequence[lcarsBellIndex % sequence.length];
    lcarsBellIndex += 1;
    sounds.play(path);
  } else {
    sounds.play(SOUND_FILES.defaultBell);
  }
}

const ticker = createTicker({
  timers: () => ({ draft: draftTimer, round: state.roundTimer }),
  onRender() {
    renderDraftTimerDigits();
    renderRoundTimerDigits();
    emitTick("draft", draftTimer);
    emitTick("round", state.roundTimer);
  },
  onExpire(name) {
    if (name === "draft") {
      renderDraftTimerButton();
    } else {
      saveState(state);
      renderRoundTimerButton();
    }
    playBellSound();
    events.emit("timer:expired", { timer: name });
  },
});
const syncTicker = ticker.sync;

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
  sounds.unlock();
  const { started, running } = timerFlags(state.roundTimer);
  toggleTimer(state.roundTimer);
  saveState(state);
  renderRoundTimerButton();
  syncTicker();
  emitTimerToggle("round", state.roundTimer, started, running);
}

function applyTheme(theme) {
  if (theme === "lcars") {
    document.documentElement.dataset.theme = "lcars";
  } else {
    delete document.documentElement.dataset.theme;
  }
  // Known leftover (moves to the theme in a later task): the theme <select>.
  const select = document.getElementById("theme-select");
  if (select) select.value = theme;
  if (starfield) {
    if (theme === "lcars") starfield.start();
    else starfield.stop();
  }
}

function setTheme(theme) {
  localStorage.setItem(THEME_STORAGE_KEY, theme);
  applyTheme(theme);
  sounds.unlock();
  if (theme === "lcars") sounds.play(SOUND_FILES.lcarsSelected);
}

function initTheme() {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  applyTheme(saved === "lcars" ? "lcars" : "default");
}

// ---- LCARS starfield background ----
// Classic "warp speed" effect: each star has a direction from screen
// center and a depth that shrinks over time, so it appears to grow and
// streak outward toward the viewer, then resets far away.
function createStarfield() {
  // Known leftover (moves to the LCARS theme in a later task).
  const canvas = document.getElementById("lcars-starfield");
  if (!canvas) return { start() {}, stop() {} };
  const ctx = canvas.getContext("2d");
  const STAR_COUNT = 500;
  const SPEED = 0.0035;
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  let stars = [];
  let width = 0;
  let height = 0;
  let cx = 0;
  let cy = 0;
  let rafId = null;

  function randomStar() {
    return {
      x: Math.random() * 2 - 1,
      y: Math.random() * 2 - 1,
      z: Math.random() * 0.6 + 0.4,
    };
  }

  function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    cx = width / 2;
    cy = height / 2;
  }

  function drawStaticFrame() {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width, height) * 0.5;
    for (const star of stars) {
      const px = cx + (star.x / star.z) * scale;
      const py = cy + (star.y / star.z) * scale;
      ctx.fillStyle = "rgba(230, 235, 255, 0.5)";
      ctx.beginPath();
      ctx.arc(px, py, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFrame() {
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(0, 0, width, height);

    const scale = Math.min(width, height) * 0.5;

    for (const star of stars) {
      const prevZ = star.z;
      star.z -= SPEED;
      if (star.z <= 0.02) {
        star.x = Math.random() * 2 - 1;
        star.y = Math.random() * 2 - 1;
        star.z = 1;
        continue;
      }
      const px = cx + (star.x / prevZ) * scale;
      const py = cy + (star.y / prevZ) * scale;
      const qx = cx + (star.x / star.z) * scale;
      const qy = cy + (star.y / star.z) * scale;
      const size = Math.max(0.4, (1 - star.z) * 2.6);
      const alpha = Math.min(1, (1 - star.z) * 1.4 + 0.15);

      ctx.strokeStyle = `rgba(230, 235, 255, ${alpha})`;
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(qx, qy);
      ctx.stroke();
    }
  }

  function loop() {
    drawFrame();
    rafId = requestAnimationFrame(loop);
  }

  function start() {
    if (document.documentElement.dataset.theme !== "lcars") return;
    if (!stars.length) stars = Array.from({ length: STAR_COUNT }, randomStar);
    if (reducedMotion) {
      drawStaticFrame();
      return;
    }
    if (rafId || document.hidden) return;
    loop();
  }

  function stop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    ctx.clearRect(0, 0, width, height);
  }

  resize();
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else {
      start();
    }
  });

  return { start, stop };
}

function renderScreens() {
  showScreen(state.screen);
  setRootState({
    screen: state.screen,
    "draft-phase": state.screen === "draft" ? state.draft.phase : null,
    ended: state.ended ? "" : null,
  });

  if (state.screen !== "draft" && timerRunning(draftTimer)) {
    timerPause(draftTimer);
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

  renderDraftTimerButton();
}

// ---- Draft phase timer ----

function resetDraftPhaseTimer() {
  draftTimer = newTimer(currentPhaseDuration(state.draft, state.draftMode));
  renderDraftTimerDigits();
  syncTicker();
}

function renderDraftTimerDigits() {
  bindText("draft-timer", timerRemaining(draftTimer));
  setRootState({ "draft-timer": timerStatus(draftTimer) });
}

function renderDraftTimerButton() {
  bindText("draft-timer-label", timerButtonLabel(draftTimer));
  setActionDisabled("toggle-draft-timer", timerRemaining(draftTimer) <= 0);
  setRootState({ "draft-timer": timerStatus(draftTimer) });
}

function onDraftTimerBtnClick() {
  sounds.unlock();
  const { started, running } = timerFlags(draftTimer);
  toggleTimer(draftTimer);
  renderDraftTimerButton();
  syncTicker();
  emitTimerToggle("draft", draftTimer, started, running);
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

// ---- Init ----

starfield = createStarfield();
initTheme();
// Known leftover (moves to the theme in a later task): the theme <select>.
document
  .getElementById("theme-select")
  ?.addEventListener("change", (e) => setTheme(e.target.value));
installForms({ "add-player": onAddPlayerSubmit });
installActions({
  "select-count": (el) => onSelectPlayerCountClick(Number(el.dataset.count)),
  "open-custom-count": onOpenCustomCountClick,
  "toggle-draft-timer": onDraftTimerBtnClick,
  "advance-draft": onDraftAdvanceClick,
  "skip-draft": onSkipDraftClick,
  "generate-round": onGenerateRoundClick,
  "toggle-round-timer": onRoundTimerBtnClick,
  "end-tournament": onEndTournamentClick,
  "clear-data": onClearDataClick,
  "apply-update": applyUpdate,
  "set-result": onSetResultClick,
  "edit-result": onEditResultClick,
  "cancel-edit-result": onCancelEditResultClick,
  "drop-player": onDropPlayerClick,
  "delete-player": onDeletePlayerClick,
  "toggle-deck-color": onToggleDeckColorClick,
  ...modalActions,
});

renderAll();
syncTicker(); // resumes a round timer that was running before a reload
