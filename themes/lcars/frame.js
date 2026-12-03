// The LCARS console frame around the core screens (see the comment at the
// top of lcars.html): header title and readout, and the five side panels.
// Driven by <html data-screen> (set by the core on every render) and the
// core's screen:changed / data:cleared events.
//
// The readout belongs to the frame on the select and draft screens (a
// stardate). On the tournament screen the frame clears it and the
// tournament console fills it; initFrame's listeners are registered before
// the consoles', so a console's own screen:changed handler wins.
import { cardsPerPick } from "../../core/draft.js";
import { stardate } from "./logic.js";

// Per screen: header title, side-panel labels, and the index of the panel
// for the current screen (marked data-lcars-current, blinks slowly).
const SCREENS = {
  select: {
    title: "CREW COMPLEMENT",
    panels: () => ["01-CREW", "02-DRAFT", "03-ROUNDS", "04-ROSTER", "05-LOG"],
    current: 0,
  },
  draft: {
    title: "DRAFT CONTROL",
    panels: (state) => {
      const cards = cardsPerPick(state.draftMode);
      return [
        `01-${state.draftMode} PLAYERS`,
        `02-${cards} ${cards === 1 ? "CARD" : "CARDS"}/PICK`,
        "03-DRAFT",
        "04-ROSTER",
        "05-LOG",
      ];
    },
    current: 2,
  },
  tournament: {
    title: "TOURNAMENT OPS",
    panels: () => ["01-DRAFT", "02-ROUNDS", "03-STANDINGS", "04-ROSTER", "05-LOG"],
    current: 1,
  },
};

export function initFrame({ events, getState }) {
  const title = document.querySelector("[data-lcars-title]");
  const readout = document.querySelector("[data-lcars-readout]");
  const panels = [...document.querySelectorAll("[data-lcars-side] [data-lcars-panel]")];

  function render(screen = document.documentElement.dataset.screen) {
    const view = SCREENS[screen] ?? SCREENS.select;
    if (title) title.textContent = view.title;
    if (readout) readout.textContent = screen === "tournament" ? "" : stardate(new Date());
    const labels = view.panels(getState());
    panels.forEach((panel, i) => {
      panel.textContent = labels[i] ?? "";
      panel.toggleAttribute("data-lcars-current", i === view.current);
    });
  }

  render();
  events.on("screen:changed", ({ to }) => render(to));
  events.on("data:cleared", () => render());
}
