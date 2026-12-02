// Slot "match-log": one <li> per match. Current-round matches show result
// buttons; past rounds and forfeits are locked text that opens for
// correction when tapped (ctx.editingMatchId).
import { playerById } from "../tournament.js";
import { escapeHtml } from "../html.js";

export function render(state, ctx) {
  const activeRound = state.currentRound - 1;
  return state.matchLog
    .map((entry) => {
      const p1 = playerById(state, entry.player1Id);
      const p2 = playerById(state, entry.player2Id);
      const editing = entry.id === ctx.editingMatchId;
      const open = editing || (entry.round === activeRound && !entry.forfeit);
      let pairingHtml;
      if (entry.player2Id == null) {
        pairingHtml = byeHtml(p1);
      } else if (open) {
        pairingHtml = resultButtonsHtml(entry, p1, p2, editing);
      } else {
        pairingHtml = lockedResultHtml(state, entry, p1, p2);
      }
      return `<li class="match-entry">
      <span class="match-round">Round ${entry.round}</span>
      <span class="match-pairing">${pairingHtml}</span>
    </li>`;
    })
    .join("");
}

function byeHtml(player) {
  const name = player ? escapeHtml(player.name) : "?";
  return `<span class="match-result match-bye">${name} — Bye</span>`;
}

function resultButtonsHtml(entry, p1, p2, editing) {
  const cancelHtml = editing
    ? `<button type="button" class="btn btn-outline match-btn" data-action="cancel-edit-result">Cancel</button>`
    : "";
  return `
    ${playerButtonHtml(entry, p1)}
    <span class="vs">vs</span>
    ${playerButtonHtml(entry, p2)}
    <button type="button" class="btn match-btn draw-btn ${entry.result === "draw" ? "active" : ""}" data-action="set-result" data-match="${escapeHtml(entry.id)}" data-result="draw">Draw</button>
    ${cancelHtml}
  `;
}

function playerButtonHtml(entry, player) {
  if (!player) return "?";
  const isWinner = entry.result === player.id;
  return `<button type="button" class="btn match-btn win-btn ${isWinner ? "active" : ""}" data-action="set-result" data-match="${escapeHtml(entry.id)}" data-result="${escapeHtml(player.id)}">${escapeHtml(player.name)}</button>`;
}

function lockedResultHtml(state, entry, p1, p2) {
  const p1Name = p1 ? escapeHtml(p1.name) : "?";
  const p2Name = p2 ? escapeHtml(p2.name) : "?";
  let outcome;
  if (entry.result === "draw") {
    outcome = "Draw";
  } else if (entry.result == null) {
    outcome = "Pending";
  } else {
    const winner = [p1, p2].find((p) => p && p.id === entry.result) || null;
    outcome = `<strong>${winner ? escapeHtml(winner.name) : "?"}</strong> won`;
    if (entry.forfeit) {
      const dropped = playerById(state, entry.forfeit);
      outcome += ` (${dropped ? escapeHtml(dropped.name) : "?"} dropped)`;
    }
  }
  return `<button type="button" class="match-result match-edit-btn" data-action="edit-result" data-match="${escapeHtml(entry.id)}" aria-label="Correct this result">${p1Name} vs ${p2Name} — ${outcome} <span class="match-edit-icon" aria-hidden="true">✎</span></button>`;
}
