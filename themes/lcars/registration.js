// The LCARS crew registration view ([data-lcars-registration] in the
// tournament screen of lcars.html), open while
// <html data-lcars-registration="open">.
//
// - Opens on its own when the tournament screen shows with the roster open
//   and no players (at init, on screen:changed and data:cleared), and with
//   ADD CREW ([data-lcars-open-registration]). Closes with DONE
//   ([data-lcars-close-registration]), and whenever the roster is closed
//   (round:generated, or a reload after the draft started) or another
//   screen shows.
// - While open the header reads "CREW REGISTRATION" / "ROSTER OPEN"; the
//   title the frame had is put back on close.
// - Manifest: "n / target CREW" (target = state.draftMode), a fill-up bar
//   and one row per player (rank, name + deck, colour band), each with
//   data-lcars-player="<id>". The newest row flashes in after player:added,
//   and focus goes back to Name. The "last registered" line and the header
//   counter are for keyboard mode (theme.css).
// - Keyboard flow on the core's add-player form: Return on Name moves to
//   Deck; Return on Deck submits (browser default). Pressing a colour
//   toggle doesn't take the focus (so the iPad keyboard stays up).
import { draftStarted } from "../../core/tournament.js";
import { escapeHtml } from "../../core/html.js";
import { bandColors } from "./logic.js";

const TITLE = "CREW REGISTRATION";
const FORM = '[data-form="add-player"]';
const TOGGLE = `${FORM} [data-action="toggle-deck-color"]`;

const text = (value, cls = "") =>
  `<span class="lcars-text${cls}">${escapeHtml(value)}</span>`;
const band = (player) =>
  `<span class="lcars-band">${bandColors(player.colors || [])
    .map((c) => `<i class="${c}"></i>`)
    .join("")}</span>`;

export function initRegistration({ events, getState }) {
  const root = document.documentElement;
  const $ = (selector) => document.querySelector(selector);
  const title = $("[data-lcars-title]");
  const readout = $("[data-lcars-readout]");
  const count = $("[data-lcars-manifest-count]");
  const slots = $("[data-lcars-manifest-slots]");
  const list = $("[data-lcars-manifest-list]");
  const last = $("[data-lcars-last]");
  const kbCount = $("[data-lcars-kb-count]");
  let savedTitle = null;

  const isOpen = () => root.dataset.lcarsRegistration === "open";
  const rosterOpen = (state) =>
    state.screen === "tournament" && !draftStarted(state);
  const nameInput = () => $(`${FORM} input[name="player-name"]`);

  function open() {
    if (!isOpen()) savedTitle = title?.textContent ?? null;
    root.dataset.lcarsRegistration = "open";
    if (title) title.textContent = TITLE;
    if (readout) readout.textContent = "ROSTER OPEN";
  }

  function close() {
    if (!isOpen()) return;
    delete root.dataset.lcarsRegistration;
    // Only if no one else (the frame, on a screen change) retitled it.
    if (title?.textContent === TITLE && savedTitle != null) {
      title.textContent = savedTitle;
    }
  }

  function renderManifest(state, newId = null) {
    const n = state.players.length;
    const target = state.draftMode;
    if (count) count.innerHTML = `<b>${n}</b> <small>/ ${target} CREW</small>`;
    if (kbCount) kbCount.textContent = `${n} / ${target} CREW`;
    if (slots) {
      slots.style.setProperty("--slots", target);
      slots.innerHTML = Array.from(
        { length: target },
        (_, i) => `<i${i < n ? ' class="on"' : ""}></i>`,
      ).join("");
    }
    if (list) {
      list.innerHTML = state.players
        .map(
          (p, i) => `<li class="lcars-crew-row${p.id === newId ? " lcars-new" : ""}" data-lcars-player="${escapeHtml(p.id)}">
          <span class="lcars-crew-n">${i + 1}</span>
          <span class="lcars-crew-who">${text(p.name)}${text(p.deck, " lcars-crew-deck")}</span>
          ${band(p)}
        </li>`,
        )
        .join("");
      list.querySelector(".lcars-new")?.scrollIntoView({ block: "nearest" });
    }
    if (last) {
      const p = state.players[n - 1];
      last.innerHTML = p
        ? `Last registered: <b>${escapeHtml(p.name)}</b> · ${escapeHtml(p.deck)} ${band(p)}`
        : "Awaiting crew…";
    }
  }

  // auto: open by itself if the roster is open and still empty.
  function sync(auto, newId = null) {
    const state = getState();
    if (!rosterOpen(state)) close();
    else if (auto && state.players.length === 0) open();
    renderManifest(state, newId);
  }

  sync(true);
  events.on("screen:changed", () => sync(true));
  events.on("data:cleared", () => sync(true));
  events.on("round:generated", () => sync(false));
  events.on("player:deleted", () => sync(false));
  events.on("player:added", ({ playerId }) => {
    sync(false, playerId);
    if (isOpen()) nameInput()?.focus();
  });

  document.addEventListener("click", (event) => {
    if (event.target.closest?.("[data-lcars-open-registration]")) {
      if (!rosterOpen(getState())) return;
      open();
      nameInput()?.focus(); // in the tap's gesture: the iPad keyboard comes up
    } else if (event.target.closest?.("[data-lcars-close-registration]")) {
      document.activeElement?.blur?.(); // lets the iPad keyboard go down
      close();
    }
  });

  // Return on Name: on to Deck, without submitting.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    if (!event.target.matches?.(`${FORM} input[name="player-name"]`)) return;
    event.preventDefault();
    event.target.form?.elements.namedItem("deck-name")?.focus();
  });

  // Colour toggles: no focus change on press, so the text field (and the
  // on-screen keyboard) stays; the click still toggles.
  for (const type of ["pointerdown", "mousedown"]) {
    document.addEventListener(type, (event) => {
      if (event.target.closest?.(TOGGLE)) event.preventDefault();
    });
  }
}
