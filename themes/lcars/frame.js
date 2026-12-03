// The LCARS console frame around the core screens (see the comment at the
// top of lcars.html): header title and readout, and the five side panels.
// Driven by <html data-screen> (set by the core on every render) and the
// core's screen:changed / data:cleared events.
//
// The readout belongs to the frame on the select and draft screens (a
// stardate). On the tournament screen the frame clears it and the
// tournament console fills it; initFrame's listeners are registered before
// the consoles', so a console's own screen:changed handler wins. The
// stardate is re-read every few seconds (a slow timer, not a frame loop)
// and only written when its text changed.
//
// While the page is hidden, <html data-lcars-hidden> pauses every frame
// animation (theme.css) and the stardate timer stops.
import { cardsPerPick } from "../../core/draft.js";
import { liveStardate } from "./logic.js";

const STARDATE_MS = 5000;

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

  // Each panel's label sits in its own span so it can end in "…" (one line).
  const labelsEls = panels.map((panel) => {
    const span = document.createElement("span");
    span.className = "lcars-panel-label";
    panel.replaceChildren(span);
    return span;
  });

  const root = document.documentElement;
  const onTournament = () => root.dataset.screen === "tournament";

  function tickStardate() {
    if (!readout || onTournament()) return;
    const text = liveStardate(new Date());
    if (readout.textContent !== text) readout.textContent = text;
  }

  function render(screen = root.dataset.screen) {
    const view = SCREENS[screen] ?? SCREENS.select;
    if (title) title.textContent = view.title;
    if (readout) readout.textContent = screen === "tournament" ? "" : liveStardate(new Date());
    const labels = view.panels(getState());
    panels.forEach((panel, i) => {
      labelsEls[i].textContent = labels[i] ?? "";
      panel.toggleAttribute("data-lcars-current", i === view.current);
    });
  }

  let timer = null;
  function onVisibility() {
    root.toggleAttribute("data-lcars-hidden", document.hidden);
    clearInterval(timer);
    timer = null;
    if (!document.hidden) {
      tickStardate();
      timer = setInterval(tickStardate, STARDATE_MS);
    }
  }

  render();
  onVisibility();
  document.addEventListener("visibilitychange", onVisibility);
  events.on("screen:changed", ({ to }) => render(to));
  events.on("data:cleared", () => render());
}
