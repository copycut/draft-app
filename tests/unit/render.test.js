import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState } from "../../core/state.js";
import { render as renderPodium } from "../../core/render/podium.js";
import { render as renderMatchLog } from "../../core/render/match-log.js";
import { render as renderPlayersTable } from "../../core/render/players-table.js";
import { render as renderAddPlayerForm } from "../../core/render/add-player-form.js";

const P = (id, name = id.toUpperCase(), extra = {}) => ({
  id,
  name,
  deck: `${name} deck`,
  ...extra,
});
const M = (id, round, p1, p2, result = null, extra = {}) => ({
  id,
  round,
  player1Id: p1,
  player2Id: p2,
  result,
  ...extra,
});
function stateWith(players, matchLog, extra = {}) {
  return { ...emptyState(), players, matchLog, ...extra };
}
const ctx = (extra = {}) => ({
  editingMatchId: null,
  animatePodium: false,
  pendingDeckColors: [],
  ...extra,
});
const count = (html, needle) => html.split(needle).length - 1;

// ---- podium ----

test("podium shows the top 3 by standings in medal order", () => {
  const s = stateWith(
    [P("a"), P("b"), P("c"), P("d")],
    [M("m1", 1, "a", "b", "b"), M("m2", 1, "c", "d", "draw")],
    { currentRound: 2 },
  );
  const html = renderPodium(s, ctx());
  assert.equal(count(html, "podium-card"), 3);
  const order = ["B", "C", "D"].map((n) => html.indexOf(`>${n}<`));
  assert.ok(
    order.every((i) => i >= 0),
    html,
  );
  assert.deepEqual(
    [...order].sort((x, y) => x - y),
    order,
  );
  assert.ok(!html.includes(">A<"));
  assert.ok(html.indexOf("🥇") < html.indexOf("🥈"));
  assert.ok(html.indexOf("🥈") < html.indexOf("🥉"));
  assert.match(html, /rank-1/);
  assert.match(html, /3 pts/);
  assert.ok(!html.includes("podium-animate"));
});

test("podium escapes names and animates on request", () => {
  const s = stateWith(
    [P("a", "<b>x</b>"), P("b")],
    [M("m1", 1, "a", "b", "a")],
    { currentRound: 2 },
  );
  const html = renderPodium(s, ctx({ animatePodium: true }));
  assert.ok(html.includes("&lt;b&gt;x&lt;/b&gt;"));
  assert.ok(!html.includes("<b>"));
  assert.match(html, /podium-animate/);
});

test("podium is empty without results", () => {
  const s = stateWith([P("a"), P("b")], [M("m1", 1, "a", "b")]);
  assert.equal(renderPodium(s, ctx()).trim(), "");
});

// ---- match log ----

test("current-round match shows 3 set-result buttons with the winner active", () => {
  const s = stateWith([P("a"), P("b")], [M("m1", 1, "a", "b", "a")], {
    currentRound: 2,
  });
  const html = renderMatchLog(s, ctx());
  assert.equal(count(html, 'data-action="set-result"'), 3);
  assert.match(html, /data-match="m1"/);
  assert.match(html, /data-result="draw"/);
  assert.match(
    html,
    /<button[^>]*class="[^"]*win-btn active[^"]*"[^>]*data-result="a"/,
  );
  assert.ok(!/win-btn active[^"]*"[^>]*data-result="b"/.test(html));
  assert.ok(!html.includes("edit-result"));
  assert.match(html, /Round 1/);
});

test("past-round match is one edit-result button", () => {
  const s = stateWith(
    [P("a"), P("b")],
    [M("m1", 1, "a", "b", "b"), M("m2", 2, "a", "b")],
    { currentRound: 3 },
  );
  const html = renderMatchLog(s, ctx());
  const first = html.split("</li>")[0];
  assert.equal(count(first, 'data-action="edit-result"'), 1);
  assert.match(first, /data-match="m1"/);
  assert.ok(first.includes("✎"));
  assert.ok(!first.includes("set-result"));
  assert.match(first, /<strong>B<\/strong> won/);
});

test("bye shows '— Bye' and no buttons", () => {
  const s = stateWith([P("a")], [M("m1", 1, "a", null, "a")], {
    currentRound: 2,
  });
  const html = renderMatchLog(s, ctx());
  assert.ok(html.includes("A — Bye"));
  assert.ok(!html.includes("<button"));
});

test("forfeit shows who dropped", () => {
  const s = stateWith(
    [P("a"), P("b", "Bob", { dropped: true })],
    [M("m1", 1, "a", "b", "a", { forfeit: "b" })],
    { currentRound: 2 },
  );
  const html = renderMatchLog(s, ctx());
  assert.ok(html.includes("(Bob dropped)"));
  assert.ok(html.includes('data-action="edit-result"'));
});

test("entry being edited shows result buttons and cancel-edit-result", () => {
  const s = stateWith(
    [P("a"), P("b")],
    [M("m1", 1, "a", "b", "b"), M("m2", 2, "a", "b")],
    { currentRound: 3 },
  );
  const html = renderMatchLog(s, ctx({ editingMatchId: "m1" }));
  const first = html.split("</li>")[0];
  assert.equal(count(first, 'data-action="set-result"'), 3);
  assert.equal(count(first, 'data-action="cancel-edit-result"'), 1);
  assert.ok(!first.includes('edit-result" data-match'));
});

test("match log escapes names", () => {
  const s = stateWith([P("a", "<i>"), P("b")], [M("m1", 1, "a", "b")], {
    currentRound: 2,
  });
  const html = renderMatchLog(s, ctx());
  assert.ok(html.includes("&lt;i&gt;"));
  assert.ok(!html.includes("<i>"));
});

// ---- players table ----

test("before the start every player has a Delete button", () => {
  const s = stateWith([P("a"), P("b")], []);
  const html = renderPlayersTable(s, ctx());
  assert.equal(count(html, 'data-action="delete-player"'), 2);
  assert.ok(!html.includes("drop-player"));
  assert.match(html, /data-player="a"/);
  assert.match(html, /<th>Points<\/th>/);
});

test("after the start active players get Drop, dropped players none", () => {
  const s = stateWith(
    [P("a"), P("b"), P("c", "C", { dropped: true })],
    [M("m1", 1, "a", "b")],
    { currentRound: 2 },
  );
  const html = renderPlayersTable(s, ctx());
  assert.equal(count(html, 'data-action="drop-player"'), 2);
  assert.ok(!html.includes('data-player="c"'));
  assert.ok(!html.includes("delete-player"));
  assert.equal(count(html, 'class="dropped-tag"'), 1);
});

test("after the end nobody can be dropped", () => {
  const s = stateWith([P("a"), P("b")], [M("m1", 1, "a", "b", "a")], {
    currentRound: 2,
    ended: true,
  });
  const html = renderPlayersTable(s, ctx());
  assert.ok(!html.includes("drop-player"));
  assert.ok(!html.includes("delete-player"));
});

test("players table escapes names and decks", () => {
  const s = stateWith([{ id: "a", name: "<x>", deck: "<y>" }], []);
  const html = renderPlayersTable(s, ctx());
  assert.ok(html.includes("&lt;x&gt;") && html.includes("&lt;y&gt;"));
  assert.ok(!html.includes("<x>") && !html.includes("<y>"));
});

// ---- add-player form ----

test("add-player form reflects pending deck colors", () => {
  const html = renderAddPlayerForm(
    emptyState(),
    ctx({ pendingDeckColors: ["U"] }),
  );
  assert.match(html, /<form[^>]*data-form="add-player"/);
  assert.equal(count(html, 'data-action="toggle-deck-color"'), 5);
  assert.match(
    html,
    /class="color-toggle-btn active"[^>]*data-color="U"[^>]*aria-pressed="true"/,
  );
  assert.equal(count(html, 'aria-pressed="false"'), 4);
  assert.ok(!/\sid="/.test(html));
});
