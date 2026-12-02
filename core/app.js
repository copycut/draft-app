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
} from "./timers.js";
import {
  playerById,
  matchById,
  draftStarted,
  activePlayers,
  statsFor,
  hasAnyResult,
  compareByStanding,
  roundGenerationStatus,
  generateRandomPairs,
  generateStandingsPairs,
  appendRound,
  pendingMatchesOf,
  dropPlayer,
} from "./tournament.js";
import { escapeHtml } from "./html.js";

let state = loadState();
let animatePodiumNextRender = false;
// The draft timer lives in memory only (a reload restarts the current
// pick/review phase); the round timer lives in `state.roundTimer` so it
// survives reloads.
let draftTimer = newTimer(0);
let draftPhaseChanged = true;
let editingMatchId = null; // a locked match-log entry currently opened for correction
let tickIntervalId = null;
let wakeLock = null;
let wakeLockPending = false;
let wakeLockWanted = false;
let starfield = null;
let pendingDeckColors = [];
const DECK_COLORS = ["W", "U", "B", "R", "G"];
const DECK_COLOR_ICON = {
  W: "assets/white.svg",
  U: "assets/blue.svg",
  B: "assets/black.svg",
  R: "assets/red.svg",
  G: "assets/green.svg",
};
const DECK_COLORLESS_ICON = "assets/gray.svg";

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
const audioPool = {};
let lcarsBellIndex = 0;

function getAudioElement(path) {
  if (!audioPool[path]) {
    const audio = new Audio(encodeURI(path));
    audio.preload = "auto";
    audioPool[path] = audio;
  }
  return audioPool[path];
}

function playSound(path) {
  const audio = getAudioElement(path);
  audio.currentTime = 0;
  audio.play().catch(() => {});
}

// iOS/Safari only allow an <audio> element to play programmatically once it
// has been played during a real user gesture. Call this from click handlers
// (Start/Resume buttons) so later timer-driven playback isn't silently blocked.
// Muted so the unlock itself is never audible, even if pause() lands late.
function unlockSounds() {
  const allPaths = [
    SOUND_FILES.defaultBell,
    SOUND_FILES.lcarsSelected,
    ...SOUND_FILES.lcarsBellSequence,
  ];
  allPaths.forEach((path) => {
    const audio = getAudioElement(path);
    audio.muted = true;
    const playPromise = audio.play();
    const finish = () => {
      audio.pause();
      audio.currentTime = 0;
      audio.muted = false;
    };
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.then(finish).catch(finish);
    } else {
      finish();
    }
  });
}

function playBellSound() {
  const isLcars = document.documentElement.dataset.theme === "lcars";
  if (isLcars) {
    const sequence = SOUND_FILES.lcarsBellSequence;
    const path = sequence[lcarsBellIndex % sequence.length];
    lcarsBellIndex += 1;
    playSound(path);
  } else {
    playSound(SOUND_FILES.defaultBell);
  }
}

function anyTimerRunning() {
  return timerRunning(draftTimer) || timerRunning(state.roundTimer);
}

// Runs a single ticker while any timer is running, and holds a screen wake
// lock for exactly that time.
function syncTicker() {
  const running = anyTimerRunning();
  if (running && tickIntervalId === null) {
    tickIntervalId = setInterval(tick, 250);
  } else if (!running && tickIntervalId !== null) {
    clearInterval(tickIntervalId);
    tickIntervalId = null;
  }
  void syncWakeLock(running);
}

function tick() {
  if (timerRunning(draftTimer) && timerRemaining(draftTimer) === 0) {
    timerPause(draftTimer);
    renderDraftTimerButton();
    playBellSound();
  }
  if (
    timerRunning(state.roundTimer) &&
    timerRemaining(state.roundTimer) === 0
  ) {
    timerPause(state.roundTimer);
    saveState(state);
    renderRoundTimerButton();
    playBellSound();
  }
  renderDraftTimerDigits();
  renderRoundTimerDigits();
  syncTicker();
}

// ---- Screen wake lock ----
// Keeps the iPad from auto-locking while a countdown is running. The
// browser drops the lock whenever the page is hidden, so it's re-requested
// on visibilitychange. Silently does nothing where unsupported.

async function syncWakeLock(wanted) {
  wakeLockWanted = wanted;
  if (!("wakeLock" in navigator)) return;

  if (!wanted) {
    if (wakeLock) {
      const lock = wakeLock;
      wakeLock = null;
      lock.release().catch(() => {});
    }
    return;
  }

  if (wakeLock || wakeLockPending || document.visibilityState !== "visible")
    return;
  wakeLockPending = true;
  try {
    const lock = await navigator.wakeLock.request("screen");
    lock.addEventListener("release", () => {
      if (wakeLock === lock) wakeLock = null;
    });
    wakeLock = lock;
    if (!wakeLockWanted) void syncWakeLock(false);
  } catch {
    // Denied (e.g. low battery mode) — the timers still work, the screen
    // just may auto-lock. Nothing useful to report to the organizer.
    wakeLock = null;
  } finally {
    wakeLockPending = false;
  }
}

// ---- Rendering ----

function renderAll() {
  renderScreens();
  renderDraftScreen();
  renderPodium();
  renderMatchLog();
  renderPlayersTable();
  renderPairingControls();
  renderAddPlayerForm();
}

function renderPodium() {
  const section = document.getElementById("standings-section");
  const podium = document.getElementById("podium");
  const shouldAnimate = animatePodiumNextRender;
  animatePodiumNextRender = false;
  podium.innerHTML = "";
  document.getElementById("tournament-date").textContent =
    state.tournamentDate || "";

  const hasStandings = state.players.length > 0 && hasAnyResult(state);
  section.classList.toggle("hidden", !hasStandings);
  if (!hasStandings) return;

  const top3 = [...state.players].sort(compareByStanding(state)).slice(0, 3);

  const medals = ["🥇", "🥈", "🥉"];

  top3.forEach((player, index) => {
    const card = document.createElement("div");
    card.className = `podium-card rank-${index + 1}${shouldAnimate ? " podium-animate" : ""}`;
    card.innerHTML = `
      <div class="medal">${medals[index]}</div>
      <div class="name">${escapeHtml(player.name)}</div>
      <div class="deck">${escapeHtml(player.deck)}</div>
      <div class="points">${statsFor(state, player.id).points} pts</div>
    `;
    podium.appendChild(card);
  });
}

function renderMatchLog() {
  const section = document.getElementById("match-log-section");
  const hasLog = state.matchLog.length > 0 && !state.ended;
  section.classList.toggle("hidden", !hasLog);
  if (!hasLog) return;

  const log = document.getElementById("match-log");
  log.innerHTML = "";

  const activeRound = state.currentRound - 1;

  state.matchLog.forEach((entry) => {
    const p1 = playerById(state, entry.player1Id);
    const p2 = playerById(state, entry.player2Id);
    const li = document.createElement("li");
    li.className = "match-entry";
    // Current-round matches show result buttons; past rounds and forfeits
    // are locked text that opens for correction when tapped.
    const editing = entry.id === editingMatchId;
    const open =
      editing || (entry.round === activeRound && !entry.forfeit);
    let pairingHtml;
    if (entry.player2Id == null) {
      pairingHtml = byeResultHtml(p1);
    } else if (open) {
      pairingHtml = matchPairingButtonsHtml(entry, p1, p2, editing);
    } else {
      pairingHtml = matchPairingResultHtml(entry, p1, p2);
    }
    li.innerHTML = `
      <span class="match-round">Round ${entry.round}</span>
      <span class="match-pairing">${pairingHtml}</span>
    `;
    log.appendChild(li);
  });

  log.querySelectorAll("button[data-match]").forEach((btn) => {
    btn.addEventListener("click", onMatchResultClick);
  });
  log.querySelectorAll("button[data-edit]").forEach((btn) => {
    btn.addEventListener("click", onEditMatchClick);
  });
  log.querySelectorAll("button[data-cancel-edit]").forEach((btn) => {
    btn.addEventListener("click", onCancelEditMatchClick);
  });
}

function byeResultHtml(player) {
  const name = player ? escapeHtml(player.name) : "?";
  return `<span class="match-result match-bye">${name} — Bye</span>`;
}

function matchPairingButtonsHtml(entry, p1, p2, editing) {
  const cancelHtml = editing
    ? `<button type="button" class="btn btn-outline match-btn" data-cancel-edit="${entry.id}">Cancel</button>`
    : "";
  return `
    ${matchPlayerButtonHtml(entry, p1)}
    <span class="vs">vs</span>
    ${matchPlayerButtonHtml(entry, p2)}
    <button type="button" class="btn match-btn draw-btn ${entry.result === "draw" ? "active" : ""}" data-match="${entry.id}" data-result="draw">Draw</button>
    ${cancelHtml}
  `;
}

function matchPlayerButtonHtml(entry, player) {
  if (!player) return "?";
  const isWinner = entry.result === player.id;
  return `<button type="button" class="btn match-btn win-btn ${isWinner ? "active" : ""}" data-match="${entry.id}" data-result="${player.id}">${escapeHtml(player.name)}</button>`;
}

function matchPairingResultHtml(entry, p1, p2) {
  const p1Name = p1 ? escapeHtml(p1.name) : "?";
  const p2Name = p2 ? escapeHtml(p2.name) : "?";
  let outcome;
  if (entry.result === "draw") {
    outcome = "Draw";
  } else if (entry.result == null) {
    outcome = "Pending";
  } else {
    const winner = [p1, p2].find((p) => p && p.id === entry.result) || null;
    outcome = `<strong>${winner ? escapeHtml(winner.name) : "?"}</strong> won`;
    if (entry.forfeit) {
      const dropped = playerById(state, entry.forfeit);
      outcome += ` (${dropped ? escapeHtml(dropped.name) : "?"} dropped)`;
    }
  }
  return `<button type="button" class="match-result match-edit-btn" data-edit="${entry.id}" aria-label="Correct this result">${p1Name} vs ${p2Name} — ${outcome} <span class="match-edit-icon" aria-hidden="true">✎</span></button>`;
}

function dropButtonHtml(player) {
  return `<button type="button" class="btn btn-outline btn-danger btn-delete" data-action="drop" data-player="${player.id}" aria-label="Drop ${escapeHtml(player.name)}">Drop</button>`;
}

function playerActionHtml(player) {
  if (!draftStarted(state)) return deleteButtonHtml(player);
  if (!state.ended && !player.dropped) return dropButtonHtml(player);
  return "";
}

function deleteButtonHtml(player) {
  return `<button type="button" class="btn btn-outline btn-danger btn-delete" data-action="delete" data-player="${player.id}" aria-label="Remove ${escapeHtml(player.name)}">Delete</button>`;
}

function deckCellHtml(player) {
  const colors = player.colors || [];
  const icons = colors.length
    ? DECK_COLORS.filter((c) => colors.includes(c)).map(
        (c) =>
          `<img class="deck-color-icon" src="${DECK_COLOR_ICON[c]}" width="16" height="16" alt="" />`,
      )
    : [
        `<img class="deck-color-icon" src="${DECK_COLORLESS_ICON}" width="16" height="16" alt="" />`,
      ];
  return `<div class="deck-cell">${icons.join("")}<span>${escapeHtml(player.deck)}</span></div>`;
}

function renderPlayersTable() {
  const tbody = document.getElementById("players-tbody");
  tbody.innerHTML = "";

  const sortedPlayers = [...state.players].sort(compareByStanding(state));

  sortedPlayers.forEach((player, index) => {
    const stats = statsFor(state, player.id);
    const tr = document.createElement("tr");
    tr.classList.toggle("dropped", Boolean(player.dropped));
    const droppedTag = player.dropped
      ? ` <span class="dropped-tag">Dropped</span>`
      : "";
    tr.innerHTML = `
      <td>#${index + 1}</td>
      <td>${escapeHtml(player.name)}${droppedTag}</td>
      <td>${deckCellHtml(player)}</td>
      <td>${stats.wins}</td>
      <td>${stats.draws}</td>
      <td>${stats.losses}</td>
      <td>${stats.points}</td>
      <td>${playerActionHtml(player)}</td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll('button[data-action="delete"]').forEach((btn) => {
    btn.addEventListener("click", onDeletePlayerClick);
  });
  tbody.querySelectorAll('button[data-action="drop"]').forEach((btn) => {
    btn.addEventListener("click", onDropPlayerClick);
  });
}

function renderPairingControls() {
  const section = document.getElementById("pairing-controls-section");
  section.classList.toggle("hidden", state.ended);
  if (state.ended) return;

  const btn = document.getElementById("generate-round-btn");
  const endBtn = document.getElementById("end-tournament-btn");
  const hint = document.getElementById("pairing-hint");
  const status = roundGenerationStatus(state);

  endBtn.disabled = !draftStarted(state);
  btn.disabled = !status.ok;
  hint.textContent = status.hint;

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
  const expired = remaining <= 0;
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  document.getElementById("round-timer-seconds").textContent =
    `${minutes}:${String(seconds).padStart(2, "0")}`;
  document
    .getElementById("round-timer-seconds")
    .classList.toggle("expired", expired);
  document
    .getElementById("pairing-controls-section")
    .classList.toggle("expired", expired);
}

function renderRoundTimerButton() {
  const btn = document.getElementById("round-timer-btn");
  btn.textContent = timerButtonLabel(state.roundTimer);
  btn.disabled = timerRemaining(state.roundTimer) <= 0;
}

function timerButtonLabel(timer) {
  if (!timer.started) return "Start";
  return timerRunning(timer) ? "Pause" : "Resume";
}

function onRoundTimerBtnClick() {
  unlockSounds();
  toggleTimer(state.roundTimer);
  saveState(state);
  renderRoundTimerButton();
  syncTicker();
}

function renderAddPlayerForm() {
  const form = document.getElementById("add-player-form");
  form.classList.toggle("hidden", draftStarted(state));
}

function applyTheme(theme) {
  if (theme === "lcars") {
    document.documentElement.dataset.theme = "lcars";
  } else {
    delete document.documentElement.dataset.theme;
  }
  document.getElementById("theme-select").value = theme;
  if (starfield) {
    if (theme === "lcars") starfield.start();
    else starfield.stop();
  }
}

function setTheme(theme) {
  localStorage.setItem(THEME_STORAGE_KEY, theme);
  applyTheme(theme);
  unlockSounds();
  if (theme === "lcars") playSound(SOUND_FILES.lcarsSelected);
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
  const canvas = document.getElementById("lcars-starfield");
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
  document
    .getElementById("player-count-screen")
    .classList.toggle("hidden", state.screen !== "select");
  document
    .getElementById("draft-screen")
    .classList.toggle("hidden", state.screen !== "draft");
  document
    .getElementById("tournament-screen")
    .classList.toggle("hidden", state.screen !== "tournament");

  if (state.screen !== "draft" && timerRunning(draftTimer)) {
    timerPause(draftTimer);
    syncTicker();
  }
}

function renderDraftScreen() {
  if (state.screen !== "draft") return;

  const { pack, pick, phase } = state.draft;
  const totalPicks = picksPerPack(state.draftMode);
  document.getElementById("draft-pack-pick").textContent =
    phase === "pick"
      ? `Pack ${pack} · Pick ${pick} / ${totalPicks}`
      : `Pack ${pack} · Review`;
  document.getElementById("draft-phase-label").textContent =
    phase === "pick" ? PASS_DIRECTION[pack] : "Review your pack";
  document
    .getElementById("draft-timer-seconds")
    .classList.toggle("review", phase === "review");

  const advanceBtn = document.getElementById("draft-advance-btn");
  if (phase === "pick" && pick < totalPicks) {
    advanceBtn.textContent = "Next Pick";
  } else if (phase === "pick") {
    advanceBtn.textContent = "Start Review";
  } else if (pack < 3) {
    advanceBtn.textContent = `Start Pack ${pack + 1}`;
  } else {
    advanceBtn.textContent = "Start Tournament";
  }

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
  const remaining = timerRemaining(draftTimer);
  const expired = remaining <= 0;
  document.getElementById("draft-timer-seconds").textContent = remaining;
  document
    .getElementById("draft-timer-seconds")
    .classList.toggle("expired", expired);
  document
    .getElementById("draft-screen")
    .classList.toggle("expired", expired);
}

function renderDraftTimerButton() {
  const btn = document.getElementById("draft-timer-btn");
  btn.textContent = timerButtonLabel(draftTimer);
  btn.disabled = timerRemaining(draftTimer) <= 0;
}

function onDraftTimerBtnClick() {
  unlockSounds();
  toggleTimer(draftTimer);
  renderDraftTimerButton();
  syncTicker();
}

function onDraftAdvanceClick() {
  const d = state.draft;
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
}

function onSkipDraftClick() {
  showConfirmModal(
    "Skip the pick timer and jump straight to the tournament screen?",
    () => {
      state.screen = "tournament";
      saveState(state);
      renderAll();
    },
  );
}

function onSelectPlayerCountClick(mode) {
  state.draftMode = mode;
  state.screen = "draft";
  state.draft = { pack: 1, pick: 1, phase: "pick" };
  state.tournamentDate = formatDateEU(new Date());
  draftPhaseChanged = true;
  saveState(state);
  renderAll();
}

function onOpenCustomCountModalClick() {
  const input = document.getElementById("custom-count-input");
  input.value = "";
  document.getElementById("custom-count-confirm").disabled = true;
  document.getElementById("custom-count-modal").classList.remove("hidden");
  input.focus();
}

function onCustomCountInputChange() {
  const value = Number(document.getElementById("custom-count-input").value);
  const valid = Number.isInteger(value) && value >= 2 && value <= 12;
  document.getElementById("custom-count-confirm").disabled = !valid;
}

function onCustomCountCancelClick() {
  document.getElementById("custom-count-modal").classList.add("hidden");
}

function onCustomCountConfirmClick() {
  const value = Number(document.getElementById("custom-count-input").value);
  if (!Number.isInteger(value) || value < 2 || value > 12) return;
  document.getElementById("custom-count-modal").classList.add("hidden");
  onSelectPlayerCountClick(value);
}

// ---- Event handlers ----

function onMatchResultClick(e) {
  const btn = e.currentTarget;
  const matchId = btn.dataset.match;
  const result = btn.dataset.result;
  const entry = matchById(state, matchId);
  if (!entry) return;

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
}

function onEditMatchClick(e) {
  editingMatchId = e.currentTarget.dataset.edit;
  renderMatchLog();
}

function onCancelEditMatchClick() {
  editingMatchId = null;
  renderMatchLog();
}

function onDropPlayerClick(e) {
  if (!draftStarted(state) || state.ended) return;

  const playerId = e.currentTarget.dataset.player;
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

  showConfirmModal(
    `Drop ${player.name}? They keep their record but won't be paired again.${forfeitText}`,
    () => {
      dropPlayer(state, playerId);
      saveState(state);
      renderAll();
    },
  );
}

function onDeletePlayerClick(e) {
  if (draftStarted(state)) return;

  const playerId = e.currentTarget.dataset.player;
  const player = playerById(state, playerId);
  if (!player) return;

  showConfirmModal(`Remove ${player.name} (${player.deck})?`, () => {
    state.players = state.players.filter((p) => p.id !== playerId);
    saveState(state);
    renderAll();
  });
}

function onAddPlayerSubmit(e) {
  e.preventDefault();
  if (draftStarted(state)) return;

  const nameInput = document.getElementById("player-name-input");
  const deckInput = document.getElementById("deck-name-input");
  const name = nameInput.value.trim();
  const deck = deckInput.value.trim();
  if (!name || !deck) return;

  state.players.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    deck,
    colors: [...pendingDeckColors],
  });

  nameInput.value = "";
  deckInput.value = "";
  resetDeckColorToggles();

  saveState(state);
  renderAll();
}

function resetDeckColorToggles() {
  pendingDeckColors = [];
  document
    .querySelectorAll("#deck-color-toggles .color-toggle-btn")
    .forEach((btn) => {
      btn.classList.remove("active");
      btn.setAttribute("aria-pressed", "false");
    });
}

function onDeckColorToggleClick(e) {
  const btn = e.currentTarget;
  const color = btn.dataset.color;
  const index = pendingDeckColors.indexOf(color);
  if (index === -1) {
    pendingDeckColors.push(color);
  } else {
    pendingDeckColors.splice(index, 1);
  }
  const active = pendingDeckColors.includes(color);
  btn.classList.toggle("active", active);
  btn.setAttribute("aria-pressed", String(active));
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
}

function onEndTournamentClick() {
  if (!draftStarted(state) || state.ended) return;

  showConfirmModal(
    "End the tournament now? Standings will be final and no more rounds can be generated.",
    () => {
      state.ended = true;
      if (timerRunning(state.roundTimer)) timerPause(state.roundTimer);
      syncTicker();
      saveState(state);
      animatePodiumNextRender = true;
      renderAll();
    },
  );
}

// ---- Clear data / confirmation modal ----

function showConfirmModal(text, onConfirm) {
  const modal = document.getElementById("confirm-modal");
  document.getElementById("confirm-modal-text").textContent = text;
  modal.classList.remove("hidden");

  const confirmBtn = document.getElementById("confirm-modal-confirm");
  const cancelBtn = document.getElementById("confirm-modal-cancel");

  function cleanup() {
    modal.classList.add("hidden");
    confirmBtn.removeEventListener("click", onConfirmClick);
    cancelBtn.removeEventListener("click", onCancelClick);
  }
  function onConfirmClick() {
    cleanup();
    onConfirm();
  }
  function onCancelClick() {
    cleanup();
  }

  confirmBtn.addEventListener("click", onConfirmClick);
  cancelBtn.addEventListener("click", onCancelClick);
}

function onClearDataClick() {
  showConfirmModal(
    "Clear all draft night data? This cannot be undone.",
    () => {
      localStorage.removeItem(STORAGE_KEY);
      state = emptyState();
      draftPhaseChanged = true;
      editingMatchId = null;
      syncTicker();
      renderAll();
    },
  );
}

// ---- Init ----

starfield = createStarfield();
initTheme();
document
  .getElementById("theme-select")
  .addEventListener("change", (e) => setTheme(e.target.value));
document
  .getElementById("add-player-form")
  .addEventListener("submit", onAddPlayerSubmit);
document
  .querySelectorAll("#deck-color-toggles .color-toggle-btn")
  .forEach((btn) => btn.addEventListener("click", onDeckColorToggleClick));
document
  .getElementById("generate-round-btn")
  .addEventListener("click", onGenerateRoundClick);
document
  .getElementById("end-tournament-btn")
  .addEventListener("click", onEndTournamentClick);
document
  .getElementById("clear-data-btn")
  .addEventListener("click", onClearDataClick);
document
  .getElementById("draft-advance-btn")
  .addEventListener("click", onDraftAdvanceClick);
document
  .getElementById("draft-timer-btn")
  .addEventListener("click", onDraftTimerBtnClick);
document
  .getElementById("round-timer-btn")
  .addEventListener("click", onRoundTimerBtnClick);
document
  .getElementById("draft-skip-btn")
  .addEventListener("click", onSkipDraftClick);
document
  .getElementById("player-count-4-btn")
  .addEventListener("click", () => onSelectPlayerCountClick(4));
document
  .getElementById("player-count-8-btn")
  .addEventListener("click", () => onSelectPlayerCountClick(8));
document
  .getElementById("player-count-custom-btn")
  .addEventListener("click", onOpenCustomCountModalClick);
document
  .getElementById("custom-count-input")
  .addEventListener("input", onCustomCountInputChange);
document
  .getElementById("custom-count-cancel")
  .addEventListener("click", onCustomCountCancelClick);
document
  .getElementById("custom-count-confirm")
  .addEventListener("click", onCustomCountConfirmClick);

// Coming back from a locked screen or another tab: catch the countdowns up
// straight away (ringing if one ran out meanwhile) and re-take the wake
// lock, which the browser released while the page was hidden.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") tick();
});

renderAll();
syncTicker(); // resumes a round timer that was running before a reload
