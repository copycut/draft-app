// Slot "podium": the top 3 players by standings, once any result exists.
import { hasAnyResult, compareByStanding, statsFor } from "../tournament.js";
import { escapeHtml } from "../html.js";

const MEDALS = ["🥇", "🥈", "🥉"];

export function render(state, ctx) {
  if (state.players.length === 0 || !hasAnyResult(state)) return "";
  const top3 = [...state.players].sort(compareByStanding(state)).slice(0, 3);
  const animate = ctx.animatePodium ? " podium-animate" : "";
  return top3
    .map(
      (player, index) => `<div class="podium-card rank-${index + 1}${animate}">
      <div class="medal">${MEDALS[index]}</div>
      <div class="name">${escapeHtml(player.name)}</div>
      <div class="deck">${escapeHtml(player.deck)}</div>
      <div class="points">${statsFor(state, player.id).points} pts</div>
    </div>`,
    )
    .join("");
}
