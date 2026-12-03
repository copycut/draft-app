// The LCARS draft console (draft screen of lcars.html): phase chips, pass
// direction, draining gauge, pack and pick lights, telemetry column, red
// alert and the time-out banner.
//
// Drawn from getState() at init (so a reload mid-alert or after time-out
// shows the right state at once) and on screen:changed, data:cleared,
// draft:phase-changed and timer:* events; timer:tick only updates the gauge
// and the alert.
//
// Shared with the tournament console: setAlert(source, on) sets
// <html data-lcars-alert="draft|round">; a source only clears its own alert.
// theme.css turns the frame red and shows [data-lcars-redalert] while it is
// set. showBanner(el, text) shows a console's [data-lcars-banner] (text
// null hides it). Both are called on every tick but write only when the
// value changes: the banner is role=status, so a rewrite could make a
// screen reader announce it again.
import { currentPhaseDuration, picksPerPack } from "../../core/draft.js";
import { timerRemaining, timerRunning } from "../../core/timers.js";
import { inAlert, gaugeLit } from "./logic.js";

const SEGMENTS = 30;
const PACKS = 3;
const TELEMETRY_ROWS = 40;
// Pack 1 and 3 pass left, pack 2 right (core PASS_DIRECTION).
const PASS_DIR = { 1: "left", 2: "right", 3: "left" };

export function setAlert(source, on) {
  const root = document.documentElement;
  const current = root.dataset.lcarsAlert;
  if (on) {
    if (current !== source) root.dataset.lcarsAlert = source;
  } else if (current === source) delete root.dataset.lcarsAlert;
}

export function showBanner(banner, text) {
  if (!banner) return;
  const value = text ?? "";
  if (banner.textContent !== value) banner.textContent = value;
  if (banner.hidden !== !text) banner.hidden = !text;
}

// Keeps `count` cells (<i>, or `tag`) in `container`, classed by
// classOf(index) and labelled by label(index).
function cells(container, count, classOf, label = () => "", tag = "i") {
  if (!container) return;
  while (container.children.length > count) container.lastChild.remove();
  while (container.children.length < count) {
    container.append(document.createElement(tag));
  }
  [...container.children].forEach((cell, i) => {
    cell.className = classOf(i);
    cell.textContent = label(i);
  });
}

function fillTelemetry(el) {
  if (!el) return;
  const num = (max, len) =>
    String(Math.floor(Math.random() * max)).padStart(len, "0");
  let rows = "";
  for (let i = 0; i < TELEMETRY_ROWS; i++) {
    rows += `<span>${num(99999, 5)} ${num(999, 3)}-${num(99, 2)}</span>`;
  }
  // Two copies so the scroll animation (translateY -50%) loops seamlessly.
  el.innerHTML = `<div>${rows}${rows}</div>`;
}

export function initDraftConsole({ events, getState }) {
  const chips = document.querySelector("[data-lcars-chips]");
  const pass = document.querySelector("[data-lcars-pass]");
  const passLabel = document.querySelector("[data-lcars-pass-label]");
  const gauge = document.querySelector("[data-lcars-gauge]");
  const packs = document.querySelector("[data-lcars-packs]");
  const picks = document.querySelector("[data-lcars-picks]");
  const banner = document.querySelector('[data-lcars-banner="draft"]');

  cells(gauge, SEGMENTS, () => "", () => "", "b");
  fillTelemetry(document.querySelector("[data-lcars-telemetry]"));

  // What the timer views need between events.
  let full = 0;
  let onDraft = false;
  let phase = "pick";

  function renderTimer(remaining, running) {
    const lit = gaugeLit(remaining, full, SEGMENTS);
    if (gauge) {
      [...gauge.children].forEach((b, i) => b.classList.toggle("off", i >= lit));
    }
    setAlert("draft", onDraft && inAlert("draft", remaining, full, running));
    const expired = onDraft && remaining <= 0;
    showBanner(
      banner,
      expired
        ? phase === "review"
          ? "REVIEW COMPLETE"
          : "TIME EXPIRED — PASS YOUR PACK"
        : null,
    );
  }

  function renderPhase(state) {
    const { pack, pick } = state.draft;
    phase = state.draft.phase;
    const total = picksPerPack(state.draftMode);
    const review = phase === "review";

    if (chips) {
      const labels = review
        ? [`PACK ${pack}`, "REVIEW"]
        : [`PACK ${pack}`, `PICK ${pick}`, `OF ${total}`];
      chips.replaceChildren(
        ...labels.map((label) => {
          const chip = document.createElement("span");
          chip.className = "lcars-chip";
          chip.textContent = label;
          return chip;
        }),
      );
    }
    if (pass) {
      if (review) delete pass.dataset.dir;
      else pass.dataset.dir = PASS_DIR[pack];
    }
    if (passLabel) {
      passLabel.textContent = review
        ? "REVIEW YOUR PACK"
        : `PASS ${PASS_DIR[pack].toUpperCase()}`;
    }
    cells(
      packs,
      PACKS,
      (i) => (i + 1 < pack ? "done" : i + 1 === pack ? "now" : ""),
      (i) => String(i + 1),
    );
    // In review the whole pack has been picked.
    cells(picks, total, (i) =>
      review || i + 1 < pick ? "done" : i + 1 === pick ? "now" : "",
    );
  }

  function render() {
    const state = getState();
    onDraft = state.screen === "draft";
    full = currentPhaseDuration(state.draft, state.draftMode) ?? 0;
    renderPhase(state);
    const timer = state.draftTimer;
    // Derived from endsAt while running, so a reload mid-alert restores it.
    renderTimer(timerRemaining(timer), timerRunning(timer));
  }

  render();
  events.on("screen:changed", render);
  events.on("data:cleared", render);
  events.on("draft:phase-changed", render);
  for (const name of ["started", "resumed", "paused", "expired"]) {
    events.on(`timer:${name}`, ({ timer }) => {
      if (timer === "draft") render();
    });
  }
  events.on("timer:tick", ({ timer, remaining }) => {
    if (timer === "draft") renderTimer(remaining, remaining > 0);
  });
}
