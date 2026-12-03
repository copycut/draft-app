// LCARS slot renderers (theme.renderers): players table with the deck
// colour band, match log as LCARS rows, the podium as steps, and the
// add-player form of the crew registration view.
//
// Each keeps the core hook contract of the slot it replaces:
// - players-table: <table> with one tbody <tr> per player, td order
//   rank, name (+ .dropped-tag), deck, wins, draws, losses, points (index 6),
//   actions (drop-player / delete-player with data-player).
// - match-log: one li.match-entry per entry (latest round first) whose
//   text holds "Round N";
//   set-result buttons (data-match, data-result; .draw-btn, .active),
//   edit-result / cancel-edit-result, .match-bye; locked text keeps the
//   core words "won", "Draw" and "dropped".
// - podium: top 3 once any result exists.
// - add-player-form: form[data-form="add-player"], inputs player-name /
//   deck-name, toggles data-action="toggle-deck-color" + data-color
//   (.active, aria-pressed), button[type=submit] (REGISTER). Also holds
//   DONE ([data-lcars-close-registration], registration.js).
//
// Theme hooks: data-lcars-player="<id>" on every table row, match-log
// player cell (bye included) and podium step (Task 6 easter eggs mark
// them); li.pending for matches without a result; [data-lcars-winner] on
// the 1st step once the tournament ended. Long text sits in .lcars-text
// (one line, ellipsis).
import {
  draftStarted,
  compareByStanding,
  statsFor,
  hasAnyResult,
  playerById,
} from "../../core/tournament.js";
import { escapeHtml } from "../../core/html.js";
import {
  DECK_COLORS,
  DECK_COLOR_NAME,
  DECK_COLOR_ICON,
} from "../../core/render/deck-colors.js";
import { bandColors } from "./logic.js";

const text = (value) => `<span class="lcars-text">${escapeHtml(value)}</span>`;
const playerAttr = (player) =>
  player ? ` data-lcars-player="${escapeHtml(player.id)}"` : "";

const byStanding = (state) =>
  [...state.players].sort(compareByStanding(state));

// ---- players-table ----

function playersTable(state) {
  const rows = byStanding(state)
    .map((player, index) => playerRowHtml(state, player, index))
    .join("");
  return `<table class="lcars-table">
      <thead>
        <tr>
          <th class="lcars-col-rank">#</th>
          <th>Name</th>
          <th>Deck</th>
          <th class="lcars-col-num">W</th>
          <th class="lcars-col-num">D</th>
          <th class="lcars-col-num">L</th>
          <th class="lcars-col-pts">Pts</th>
          <th class="lcars-col-act"></th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function playerRowHtml(state, player, index) {
  const stats = statsFor(state, player.id);
  // Same row text as the core's table (rank "#n", " Dropped").
  const dropped = player.dropped
    ? ` <span class="dropped-tag">Dropped</span>`
    : "";
  const band = bandColors(player.colors || [])
    .map((c) => `<i class="${c}"></i>`)
    .join("");
  return `<tr${player.dropped ? ' class="dropped"' : ""}${playerAttr(player)}>
      <td>#${index + 1}</td>
      <td><div class="lcars-cell">${text(player.name)}${dropped}</div></td>
      <td><div class="lcars-cell">${text(player.deck)}<span class="lcars-band">${band}</span></div></td>
      <td>${stats.wins}</td>
      <td>${stats.draws}</td>
      <td>${stats.losses}</td>
      <td class="lcars-pts">${stats.points}</td>
      <td>${rowActionHtml(state, player)}</td>
    </tr>`;
}

function rowActionHtml(state, player) {
  const name = escapeHtml(player.name);
  const id = escapeHtml(player.id);
  if (!draftStarted(state)) {
    return `<button type="button" class="btn btn-outline btn-danger btn-delete" data-action="delete-player" data-player="${id}" aria-label="Remove ${name}">Delete</button>`;
  }
  if (!state.ended && !player.dropped) {
    return `<button type="button" class="btn btn-outline btn-danger btn-delete" data-action="drop-player" data-player="${id}" aria-label="Drop ${name}">Drop</button>`;
  }
  return "";
}

// ---- match-log ----

function matchLog(state, ctx) {
  const activeRound = state.currentRound - 1;
  // Latest round first (as in the mockup), so open matches sit on top.
  return [...state.matchLog]
    .sort((a, b) => b.round - a.round)
    .map((entry) => {
      const p1 = playerById(state, entry.player1Id);
      const p2 = playerById(state, entry.player2Id);
      const editing = entry.id === ctx.editingMatchId;
      const open = editing || (entry.round === activeRound && !entry.forfeit);
      let pairing;
      if (entry.player2Id == null) pairing = byeHtml(p1);
      else if (open) pairing = openHtml(entry, p1, p2, editing);
      else pairing = lockedHtml(state, entry, p1, p2);
      const pending = entry.result == null ? " pending" : "";
      // "Round N" stays in the text; theme.css shows it as "R N".
      return `<li class="match-entry${pending}">
      <span class="match-round"><span class="lcars-round-word">Round</span> ${entry.round}</span>
      <span class="match-pairing">${pairing}</span>
    </li>`;
    })
    .join("");
}

function byeHtml(player) {
  return `<span class="match-result match-bye lcars-p win"${playerAttr(player)}>${text(player ? player.name : "?")}</span><span class="vs">Bye</span><span class="lcars-p lcars-p-empty"></span>`;
}

function openHtml(entry, p1, p2, editing) {
  const match = escapeHtml(entry.id);
  const cancel = editing
    ? `<button type="button" class="btn match-btn lcars-cancel" data-action="cancel-edit-result">Cancel</button>`
    : "";
  return `${winButtonHtml(entry, p1)}<span class="vs">VS</span>${winButtonHtml(entry, p2)}<button type="button" class="btn match-btn draw-btn${entry.result === "draw" ? " active" : ""}" data-action="set-result" data-match="${match}" data-result="draw">Draw</button>${cancel}`;
}

function winButtonHtml(entry, player) {
  if (!player) return `<span class="lcars-p">?</span>`;
  const active = entry.result === player.id ? " active" : "";
  return `<button type="button" class="btn match-btn win-btn lcars-p${active}" data-action="set-result" data-match="${escapeHtml(entry.id)}" data-result="${escapeHtml(player.id)}"${playerAttr(player)}>${text(player.name)}</button>`;
}

// A past (or forfeited) result: one button opening the correction editor.
function lockedHtml(state, entry, p1, p2) {
  const cell = (player) => {
    if (!player) return `<span class="lcars-p">?</span>`;
    let tag = "";
    if (entry.forfeit === player.id) tag = "dropped";
    else if (entry.result === player.id) tag = "won";
    const win = entry.result === player.id ? " win" : "";
    const tagHtml = tag ? `<span class="lcars-tag">${tag}</span>` : "";
    return `<span class="lcars-p${win}"${playerAttr(player)}>${text(player.name)}${tagHtml}</span>`;
  };
  const between = entry.result === "draw" ? "Draw" : "VS";
  return `<button type="button" class="match-result match-edit-btn" data-action="edit-result" data-match="${escapeHtml(entry.id)}" aria-label="Correct this result">${cell(p1)}<span class="vs">${between}</span>${cell(p2)}<span class="match-edit-icon" aria-hidden="true">✎</span></button>`;
}

// ---- podium ----

function podium(state, ctx) {
  if (state.players.length === 0 || !hasAnyResult(state)) return "";
  const animate = ctx.animatePodium ? " podium-animate" : "";
  return byStanding(state)
    .slice(0, 3)
    .map((player, index) => {
      const rank = index + 1;
      const winner = rank === 1 && state.ended ? " data-lcars-winner" : "";
      return `<div class="lcars-step rank-${rank}${animate}"${playerAttr(player)}${winner}>
      <div class="lcars-step-name">${text(player.name)}</div>
      <div class="lcars-step-pts">${statsFor(state, player.id).points} pts</div>
      <div class="lcars-step-block">${rank}</div>
    </div>`;
    })
    .join("");
}

// ---- add-player-form ----

// Label tab + big field per line; Return on Name goes to Deck and Return on
// Deck registers (registration.js), hence the enterkeyhint values.
function addPlayerForm(state, ctx) {
  const toggles = DECK_COLORS.map((color) => {
    const on = ctx.pendingDeckColors.includes(color);
    return `<button type="button" class="color-toggle-btn lcars-toggle${on ? " active" : ""}" data-action="toggle-deck-color" data-color="${color}" aria-label="${DECK_COLOR_NAME[color]}" aria-pressed="${on}"><img src="${DECK_COLOR_ICON[color]}" width="40" height="40" alt="" /><span>${DECK_COLOR_NAME[color]}</span></button>`;
  }).join("");
  const field = (key, name, label, ariaLabel, hint) =>
    `<label class="lcars-field lcars-field-${key}"><span class="lcars-tab">${label}</span><input type="text" name="${name}" aria-label="${ariaLabel}" enterkeyhint="${hint}" autocomplete="off" autocorrect="off" spellcheck="false" required /></label>`;
  return `<form class="add-player-form lcars-reg-form" data-form="add-player">
      ${field("name", "player-name", "Name", "Player name", "next")}
      ${field("deck", "deck-name", "Deck", "Deck name", "done")}
      <div class="lcars-field lcars-field-colours"><span class="lcars-tab">Colours</span><div class="color-toggle-group lcars-toggles">${toggles}</div></div>
      <div class="lcars-reg-actions">
        <button type="submit" class="lcars-reg-submit">Register</button>
        <button type="button" class="lcars-reg-done" data-lcars-close-registration>Done</button>
      </div>
    </form>`;
}

export const renderers = {
  "players-table": playersTable,
  "match-log": matchLog,
  podium,
  "add-player-form": addPlayerForm,
};
