// The LCARS tournament console (tournament screen of lcars.html): header
// readout, round gauge, round red alert and the round time-out banner.
// The slots (players table, match log, podium) are drawn by renderers.js.
//
// Readout: "ROUND n · m CREW" (n = latest generated round, as the core's
// current-round bind; m = active players), "ROSTER OPEN" before round 1,
// "MISSION COMPLETE" once ended. The frame clears the readout on the
// tournament screen; this console's listeners are registered after the
// frame's, so it fills it again.
//
// Drawn from getState() at init (a reload mid-alert or after time-out shows
// the right state at once) and on screen / data / tournament events and
// timer:* for the round; timer:tick only updates the gauge, alert and
// banner. The alert and banner only show on the tournament screen, before
// the tournament ended.
import { ROUND_SECONDS } from "../../core/state.js";
import { activePlayers, draftStarted } from "../../core/tournament.js";
import { timerRemaining, timerRunning } from "../../core/timers.js";
import { inAlert, gaugeLit } from "./logic.js";
import { setAlert, showBanner } from "./draft.js";

const SEGMENTS = 25;

function readoutText(state) {
  if (state.ended) return "MISSION COMPLETE";
  if (!draftStarted(state)) return "ROSTER OPEN";
  return `ROUND ${state.currentRound - 1} · ${activePlayers(state).length} CREW`;
}

export function initTournamentConsole({ events, getState }) {
  const readout = document.querySelector("[data-lcars-readout]");
  const gauge = document.querySelector("[data-lcars-round-gauge]");
  const banner = document.querySelector('[data-lcars-banner="round"]');

  if (gauge) {
    gauge.replaceChildren(
      ...Array.from({ length: SEGMENTS }, () => document.createElement("b")),
    );
  }

  let live = false; // on the tournament screen, not ended

  function renderTimer(remaining, running) {
    const lit = gaugeLit(remaining, ROUND_SECONDS, SEGMENTS);
    if (gauge) {
      [...gauge.children].forEach((b, i) => b.classList.toggle("off", i >= lit));
    }
    setAlert("round", live && inAlert("round", remaining, ROUND_SECONDS, running));
    showBanner(banner, live && remaining <= 0 ? "ROUND TIME EXPIRED" : null);
  }

  function render() {
    const state = getState();
    const onTournament = state.screen === "tournament";
    live = onTournament && !state.ended;
    if (readout && onTournament) readout.textContent = readoutText(state);
    const timer = state.roundTimer;
    // Derived from endsAt while running, so a reload mid-alert restores it.
    renderTimer(timerRemaining(timer), timerRunning(timer));
  }

  render();
  for (const name of [
    "screen:changed",
    "data:cleared",
    "round:generated",
    "player:added",
    "player:deleted",
    "player:dropped",
    "tournament:ended",
  ]) {
    events.on(name, render);
  }
  for (const name of ["started", "resumed", "paused", "expired"]) {
    events.on(`timer:${name}`, ({ timer }) => {
      if (timer === "round") render();
    });
  }
  events.on("timer:tick", ({ timer, remaining }) => {
    if (timer === "round") renderTimer(remaining, remaining > 0);
  });
}
