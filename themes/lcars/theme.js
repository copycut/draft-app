// LCARS theme: the console frame (frame.js), the draft console (draft.js),
// the tournament console (tournament.js) and its slot renderers
// (renderers.js), the crew registration view (registration.js) with its
// keyboard mode (keyboard.js), the Borg / Klingon easter eggs
// (easter-eggs.js), a different hail each time a timer runs
// out, console sounds (audio.js) and a "selected" chirp the first time audio unlocks after the theme
// was picked.
import { THEME_SWITCHED_KEY } from "../index.js";
import { initFrame } from "./frame.js";
import { initDraftConsole } from "./draft.js";
import { initTournamentConsole } from "./tournament.js";
import { initRegistration } from "./registration.js";
import { initKeyboardMode } from "./keyboard.js";
import { initEasterEggs } from "./easter-eggs.js";
import { renderers } from "./renderers.js";
import { initAudio, SELECTED, SOUND_FILES } from "./audio.js";

const sound = (file) => new URL(`./sounds/${file}`, import.meta.url).href;

const HAILS = [
  "hailalert_1.mp3",
  "hailalert_2.mp3",
  "hailbeep2_clean.mp3",
  "hailbeep3_clean.mp3",
  "hailbeep4_clean.mp3",
  "hailbeep_5.mp3",
  "hailbeep_clean.mp3",
  "tos_com_beep_1.mp3",
].map(sound);

function takeSwitchedFlag() {
  try {
    const switched = sessionStorage.getItem(THEME_SWITCHED_KEY);
    sessionStorage.removeItem(THEME_SWITCHED_KEY);
    return switched === "lcars";
  } catch {
    return false;
  }
}

export default {
  name: "lcars",
  sounds: [SELECTED, ...SOUND_FILES, ...HAILS],
  renderers,
  init({ events, sounds, getState }) {
    // First, so the consoles' listeners for the same events run after it.
    initFrame({ events, getState });
    initDraftConsole({ events, getState });
    initTournamentConsole({ events, getState });
    // After the frame and tournament console: owns the header while open.
    initRegistration({ events, getState });
    initKeyboardMode();
    initEasterEggs();

    let nextHail = 0;
    events.on("timer:expired", () => {
      sounds.play(HAILS[nextHail % HAILS.length]);
      nextHail += 1;
    });

    // Audio can't play before a user gesture, so the chirp waits for the
    // first tap after the chooser opened this page.
    initAudio({ events, sounds, getState, selectedOnFirstUnlock: takeSwitchedFlag() });
  },
};
