// LCARS easter eggs: the glitches of marked players' text
// ([data-lcars-egg] .lcars-text; markers and tags come from markup.js).
//
// - Borg: on each beat (~900 ms), sometimes 1-2 letters of a decorative copy
//   turn into hex digits for ~220 ms (the tear itself is CSS keyframes).
// - Klingon: every 4-6 s the copy turns into pIqaD glyphs letter by letter
//   (toGlyphs), holds ~0.9 s, then clears.
//
// The copy sits in data-glyph, drawn by a ::after overlay in the same box
// (theme.css, .glyphs); the real text node is never touched, so the
// accessible name and the core hooks keep the real name.
//
// One shared setTimeout scheduler drives every element: it wakes at the
// earliest due step (900 ms beat, 60 ms while a Klingon name is being
// written) and stops when no marked text is on the page, when the page is
// hidden, or under prefers-reduced-motion. A MutationObserver on the page
// (child lists only) restarts it after a render adds marked text.
import { toGlyphs } from "./logic.js";

const TEXT = "[data-lcars-egg] .lcars-text";
const BEAT = 900;
const HEX_MS = 220;
const HEX_CHANCE = 0.35;
const WRITE_STEP = 60;
const HOLD_MS = 900;
const KL_GAP = () => 4000 + Math.random() * 2000;

const egg = (el) => el.closest("[data-lcars-egg]")?.dataset.lcarsEgg;

function show(el, glyph) {
  el.dataset.glyph = glyph;
  el.classList.add("glyphs");
}

function clear(el) {
  delete el.dataset.glyph;
  el.classList.remove("glyphs");
}

function hexed(text) {
  const chars = [...text];
  const spots = chars.flatMap((c, i) => (c.trim() ? [i] : []));
  const n = Math.min(spots.length, 1 + Math.floor(Math.random() * 2));
  for (let k = 0; k < n; k++) {
    const [i] = spots.splice(Math.floor(Math.random() * spots.length), 1);
    let digit;
    do digit = Math.floor(Math.random() * 16).toString(16).toUpperCase();
    while (digit === chars[i].toUpperCase());
    chars[i] = digit;
  }
  return chars.join("");
}

// One step of an element's cycle; returns when it is due next.
function step(el, s, now) {
  const text = el.textContent;
  if (s.egg === "borg") {
    if (s.phase === "hex") {
      clear(el);
      s.phase = "idle";
      return now + BEAT - HEX_MS;
    }
    if (Math.random() < HEX_CHANCE) {
      show(el, hexed(text));
      s.phase = "hex";
      return now + HEX_MS;
    }
    return now + BEAT;
  }
  // Klingon
  if (s.phase === "hold") {
    clear(el);
    s.phase = "idle";
    return now + KL_GAP();
  }
  if (s.phase === "idle") {
    s.phase = "write";
    s.i = 0;
  }
  s.i += 1;
  show(el, toGlyphs(text.slice(0, s.i)) + text.slice(s.i));
  if (s.i < [...text].length) return now + WRITE_STEP;
  s.phase = "hold";
  return now + HOLD_MS;
}

export function initEasterEggs() {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const states = new WeakMap();
  let timer = null;
  let fontAsked = false;

  const allowed = () =>
    !reduce?.matches && document.visibilityState !== "hidden";

  function stop() {
    clearTimeout(timer);
    timer = null;
    for (const el of document.querySelectorAll(".lcars-text.glyphs")) clear(el);
  }

  function tick() {
    timer = null;
    if (!allowed()) return;
    const els = document.querySelectorAll(TEXT);
    if (els.length === 0) return; // idle until the observer sees new text
    const now = Date.now();
    let next = now + BEAT;
    for (const el of els) {
      let s = states.get(el);
      const kind = egg(el);
      if (!s || s.egg !== kind) {
        // Staggered first glitch, so rows don't flicker in step.
        const first = kind === "borg" ? Math.random() * BEAT : 800 + Math.random() * 2500;
        s = { egg: kind, phase: "idle", i: 0, due: now + first };
        states.set(el, s);
        if (kind === "klingon" && !fontAsked) {
          fontAsked = true;
          document.fonts?.load('16px "LCARS Glyphs"', "").catch(() => {});
        }
      }
      if (s.due <= now) s.due = step(el, s, now);
      next = Math.min(next, s.due);
    }
    timer = setTimeout(tick, Math.max(16, next - now));
  }

  function wake() {
    if (timer === null && allowed()) timer = setTimeout(tick, 0);
  }

  new MutationObserver(wake).observe(document.body, {
    childList: true,
    subtree: true,
  });
  document.addEventListener("visibilitychange", () =>
    allowed() ? wake() : stop(),
  );
  reduce?.addEventListener?.("change", () => (allowed() ? wake() : stop()));
  wake();
}
