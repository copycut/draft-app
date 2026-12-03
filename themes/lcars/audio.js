// LCARS console sounds. One sound per tap: a capture-phase click listener
// notes the tap and, at the end of that event, plays the winning
// sound: SELECTED > ADVANCE / REGISTERED > TAP (TAP only for buttons and
// pills). ALERT plays once per red alert, when <html data-lcars-alert>
// appears; pausing and resuming inside the same window does not repeat it.
// Hails (timer expiry) stay in theme.js.
import { timerRemaining } from "../../core/timers.js";

const sound = (file) => new URL(`./sounds/${file}`, import.meta.url).href;

export const TAP = sound("tap.wav");
export const ADVANCE = sound("advance.wav");
export const ALERT = sound("alert.wav");
export const REGISTERED = sound("registered.wav");
export const SELECTED = sound("selected.mp3");
// Decorative side panels: each has its own burble, just for fun.
export const PANELS = [1, 2, 3, 4, 5].map((n) => sound(`panel-${n}.wav`));
export const SOUND_FILES = [TAP, ADVANCE, ALERT, REGISTERED, ...PANELS];

const TAP_TARGET = 'button, [role="button"], .lcars-head-pill, [class*="pill"]';
const ADD_PLAYER_SUBMIT = '[data-form="add-player"] button[type="submit"]';
// A selected chirp that unlocked on touchend swallows the click that follows.
const SELECTED_GRACE_MS = 1000;

export function initAudio({ events, sounds, getState, selectedOnFirstUnlock = false }) {
  let pending = null; // best sound for the tap in progress
  let rank = 0;
  let clickCount = 0; // clicks seen
  let playedClick = 0; // the click that already played a sound
  let selectedAt = -Infinity;

  const RANK = { tap: 1, event: 2, selected: 3 };

  function want(file, level) {
    if (level > rank) {
      pending = file;
      rank = level;
    }
  }

  function flush() {
    const file = pending;
    const level = rank;
    pending = null;
    rank = 0;
    if (!file) return;
    if (level === RANK.selected) selectedAt = Date.now();
    else if (Date.now() - selectedAt < SELECTED_GRACE_MS) return;
    playedClick = clickCount;
    sounds.play(file);
  }

  document.addEventListener(
    "click",
    (event) => {
      clickCount += 1;
      const target = event.target instanceof Element ? event.target : null;
      const button = target?.closest(TAP_TARGET);
      const panel = target?.closest("[data-lcars-panel]");
      if (panel) {
        want(PANELS[(Number(panel.dataset.lcarsPanel) - 1) % PANELS.length], RANK.tap);
        panel.classList.remove("lcars-panel-poke");
        void panel.offsetWidth; // restart the flash on quick repeat taps
        panel.classList.add("lcars-panel-poke");
      } else if (button?.closest(ADD_PLAYER_SUBMIT) || button?.matches(ADD_PLAYER_SUBMIT)) {
        // The chirp comes with player:added; an invalid form stays silent.
      } else if (target?.closest('[data-action="advance-draft"]')) {
        want(ADVANCE, RANK.event);
      } else if (button) {
        want(TAP, RANK.tap);
      }
      // The core's unlock listener comes later in the capture phase; play
      // after it (window, bubble) so the unlock never mutes this sound.
      // The timeout only covers a click stopped on its way.
      setTimeout(flush, 0);
    },
    true,
  );
  window.addEventListener("click", flush);

  events.on("player:added", () => {
    if (playedClick === clickCount) return;
    sounds.play(REGISTERED);
  });

  if (selectedOnFirstUnlock) {
    // The unlock happens inside a gesture (touchend or click).
    sounds.onFirstUnlock(() => {
      want(SELECTED, RANK.selected);
      setTimeout(flush, 0);
    });
  }

  // Red alert: once per appearance. Pausing clears the alert and resuming
  // sets it again; that must stay silent while the timer is still inside the
  // window it was paused in (remaining no more than it was at the pause).
  // Only a real pause (timer:paused) counts: Next Pick / Next pairings also
  // clear the alert, but with a fresh idle timer, and the next alert must
  // sound.
  const root = document.documentElement;
  let lastSource = root.dataset.lcarsAlert ?? null; // null: no alert
  let pauseMark = null; // { source, remaining } from the latest timer:paused
  let pausedAt = null; // { source, remaining } when an alert ended by a pause

  function timerFor(source) {
    const state = getState();
    return source === "round" ? state.roundTimer : state.draftTimer;
  }

  events.on("timer:paused", ({ timer }) => {
    const t = timerFor(timer);
    pauseMark = t ? { source: timer, remaining: timerRemaining(t) } : null;
  });
  const forget = () => {
    pauseMark = null;
    pausedAt = null;
  };
  // A resume keeps pausedAt: the alert it brings back must stay silent.
  events.on("timer:resumed", () => {
    pauseMark = null;
  });
  for (const name of [
    "timer:started",
    "draft:phase-changed",
    "round:generated",
    "screen:changed",
    "data:cleared",
  ]) {
    events.on(name, forget);
  }

  new MutationObserver(() => {
    const now = root.dataset.lcarsAlert ?? null;
    if (now === null && lastSource !== null) {
      // The observer runs after the task that cleared the alert, so a
      // timer:paused from that same tap is already in pauseMark.
      pausedAt = pauseMark?.source === lastSource ? pauseMark : null;
      pauseMark = null;
    } else if (now !== null && lastSource === null) {
      const timer = timerFor(now);
      const remaining = timer ? timerRemaining(timer) : 0;
      const resumed =
        pausedAt?.source === now && remaining <= pausedAt.remaining;
      pausedAt = null;
      if (!resumed) sounds.play(ALERT);
    }
    lastSource = now;
  }).observe(root, { attributes: true, attributeFilter: ["data-lcars-alert"] });
}
