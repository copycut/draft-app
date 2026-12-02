// Slot "add-player-form": name, deck and deck-color toggles. Submitted
// through the core's delegated submit handler (data-form="add-player").
// Input values are not part of the markup: re-rendering the slot keeps
// what was typed (see fillSlot in core/dom.js).
import {
  DECK_COLORS,
  DECK_COLOR_NAME,
  DECK_COLOR_ICON,
} from "./deck-colors.js";

export function render(state, ctx) {
  const toggles = DECK_COLORS.map((color) => {
    const active = ctx.pendingDeckColors.includes(color);
    return `<button
              type="button"
              class="color-toggle-btn${active ? " active" : ""}"
              data-action="toggle-deck-color"
              data-color="${color}"
              aria-label="${DECK_COLOR_NAME[color]}"
              aria-pressed="${active}"
            >
              <img src="${DECK_COLOR_ICON[color]}" width="24" height="24" alt="${color}" />
            </button>`;
  }).join("\n            ");
  return `<form class="add-player-form" data-form="add-player">
          <input
            type="text"
            name="player-name"
            placeholder="Player name"
            aria-label="Player name"
            required
          />
          <input
            type="text"
            name="deck-name"
            placeholder="Deck name"
            aria-label="Deck name"
            required
          />
          <div class="color-toggle-group">
            ${toggles}
          </div>
          <button type="submit" class="btn btn-accent">Add player</button>
        </form>`;
}
