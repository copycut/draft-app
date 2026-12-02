// Slot "players-table": every player by standing, with Delete (before the
// draft results start) or Drop (while the tournament runs).
import { draftStarted, compareByStanding, statsFor } from "../tournament.js";
import { escapeHtml } from "../html.js";
import {
  DECK_COLORS,
  DECK_COLOR_ICON,
  DECK_COLORLESS_ICON,
} from "./deck-colors.js";

export function render(state) {
  const rows = [...state.players]
    .sort(compareByStanding(state))
    .map((player, index) => rowHtml(state, player, index))
    .join("");
  return `<table>
      <thead>
        <tr>
          <th></th>
          <th>Player</th>
          <th>Deck</th>
          <th>Wins</th>
          <th>Draws</th>
          <th>Losses</th>
          <th>Points</th>
          <th></th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function rowHtml(state, player, index) {
  const stats = statsFor(state, player.id);
  const droppedTag = player.dropped
    ? ` <span class="dropped-tag">Dropped</span>`
    : "";
  return `<tr${player.dropped ? ' class="dropped"' : ""}>
      <td>#${index + 1}</td>
      <td>${escapeHtml(player.name)}${droppedTag}</td>
      <td>${deckCellHtml(player)}</td>
      <td>${stats.wins}</td>
      <td>${stats.draws}</td>
      <td>${stats.losses}</td>
      <td>${stats.points}</td>
      <td>${actionHtml(state, player)}</td>
    </tr>`;
}

function actionHtml(state, player) {
  if (!draftStarted(state)) {
    return `<button type="button" class="btn btn-outline btn-danger btn-delete" data-action="delete-player" data-player="${escapeHtml(player.id)}" aria-label="Remove ${escapeHtml(player.name)}">Delete</button>`;
  }
  if (!state.ended && !player.dropped) {
    return `<button type="button" class="btn btn-outline btn-danger btn-delete" data-action="drop-player" data-player="${escapeHtml(player.id)}" aria-label="Drop ${escapeHtml(player.name)}">Drop</button>`;
  }
  return "";
}

function deckCellHtml(player) {
  const colors = player.colors || [];
  const icons = colors.length
    ? DECK_COLORS.filter((c) => colors.includes(c)).map((c) =>
        iconHtml(DECK_COLOR_ICON[c]),
      )
    : [iconHtml(DECK_COLORLESS_ICON)];
  return `<div class="deck-cell">${icons.join("")}<span>${escapeHtml(player.deck)}</span></div>`;
}

function iconHtml(src) {
  return `<img class="deck-color-icon" src="${src}" width="16" height="16" alt="" />`;
}
