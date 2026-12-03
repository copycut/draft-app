// The only place e2e selectors live. Specs go through these helpers.
import { test } from "@playwright/test";

export const S = {
  playerCountScreen: 'body [data-screen="select"]',
  count4: '[data-action="select-count"][data-count="4"]',
  count8: '[data-action="select-count"][data-count="8"]',
  countCustom: '[data-action="open-custom-count"]',
  customCountInput: '[data-modal="custom-count"] input',
  customCountConfirm: '[data-action="custom-count-confirm"]',
  draftScreen: 'body [data-screen="draft"]',
  draftTimer: '[data-bind="draft-timer"]',
  draftTimerBtn: '[data-action="toggle-draft-timer"]',
  draftSkip: '[data-action="skip-draft"]',
  draftAdvance: '[data-action="advance-draft"]',
  tournamentScreen: 'body [data-screen="tournament"]',
  roundTimer: '[data-bind="round-timer"]',
  roundTimerBtn: '[data-action="toggle-round-timer"]',
  generateRound: '[data-action="generate-round"]',
  pairingHint: '[data-bind="pairing-hint"]',
  currentRound: '[data-bind="current-round"]',
  endTournament: '[data-action="end-tournament"]',
  // Core-rendered slot contents.
  matchLog: '[data-slot="match-log"]',
  matchEntry: '[data-slot="match-log"] .match-entry',
  matchWinBtn: '[data-slot="match-log"] [data-action="set-result"]',
  matchEditBtn: '[data-slot="match-log"] [data-action="edit-result"]',
  matchDrawBtn:
    '[data-slot="match-log"] [data-action="set-result"][data-result="draw"]',
  matchCancelEdit: '[data-slot="match-log"] [data-action="cancel-edit-result"]',
  // Relative to a match entry / player row (for chained locators).
  entryResultBtn: '[data-action="set-result"]',
  entryEditBtn: '[data-action="edit-result"]',
  entryDrawBtn: '[data-action="set-result"][data-result="draw"]',
  entryCancelEdit: '[data-action="cancel-edit-result"]',
  rowDropBtn: '[data-action="drop-player"]',
  rowDeleteBtn: '[data-action="delete-player"]',
  rowDroppedTag: ".dropped-tag",
  matchBye: '[data-slot="match-log"] .match-bye',
  playerNameInput: '[data-form="add-player"] input[name="player-name"]',
  playerDeckInput: '[data-form="add-player"] input[name="deck-name"]',
  addPlayerSubmit: '[data-form="add-player"] button[type=submit]',
  deckColorBtn: '[data-form="add-player"] [data-action="toggle-deck-color"]',
  playerRow: '[data-slot="players-table"] tbody tr',
  playerCell: "td",
  dropBtn: '[data-slot="players-table"] [data-action="drop-player"]',
  droppedTag: '[data-slot="players-table"] .dropped-tag',
  confirmModal: '[data-modal="confirm"]',
  confirmText: '[data-modal="confirm"] .modal-box p',
  confirmOk: '[data-action="modal-confirm"]',
  updateBar: ".update-bar",
  updateBarReload: '.update-bar [data-action="apply-update"]',
  soundBar: ".sound-bar",
  // Set on <html> by the core's first render.
  appReady: "html[data-screen]",
  // Theme pages and the chooser (index.html).
  changeThemeLink: 'a[href="index.html?choose"]',
  chooser: "[data-chooser]",
  chooserCard: "[data-chooser] [data-theme-choice]",
  // Test-only page with just the required hooks (tests/fixtures).
  minimalPage: "tests/fixtures/minimal.html",
  unknownAction: '[data-action="not-a-core-action"]',
  // LCARS console frame (lcars.html only; lcars-*.spec.js).
  lcarsFrame: "[data-lcars-frame]",
  lcarsTitle: "[data-lcars-title]",
  lcarsReadout: "[data-lcars-readout]",
  lcarsPanel: "[data-lcars-side] [data-lcars-panel]",
  lcarsCurrentPanel: "[data-lcars-side] [data-lcars-panel][data-lcars-current]",
  starfield: "#lcars-starfield",
  // LCARS draft console.
  lcarsChip: "[data-lcars-chips] > *",
  lcarsPass: "[data-lcars-pass]",
  lcarsGaugeSegment: "[data-lcars-gauge] b",
  lcarsGaugeLit: "[data-lcars-gauge] b:not(.off)",
  lcarsPackCell: "[data-lcars-packs] > *",
  lcarsPickCell: "[data-lcars-picks] > *",
  lcarsPickDone: "[data-lcars-picks] > .done",
  lcarsPickNow: "[data-lcars-picks] > .now",
  lcarsTelemetry: "[data-lcars-telemetry]",
  lcarsDraftBanner: '[data-lcars-banner="draft"]',
  lcarsRedAlert: "[data-lcars-redalert]",
  lcarsConsole: "[data-lcars-console]",
  clearData: '[data-action="clear-data"]',
  lcarsDraftAlert: 'html[data-lcars-alert="draft"]',
  lcarsAnyAlert: "html[data-lcars-alert]",
  // LCARS tournament console.
  lcarsRoundBanner: '[data-lcars-banner="round"]',
  lcarsRoundAlert: 'html[data-lcars-alert="round"]',
  lcarsRoundGaugeLit: "[data-lcars-round-gauge] b:not(.off)",
  lcarsBandCell: ".lcars-band > i", // relative to a player row
  matchPending: '[data-slot="match-log"] .match-entry.pending',
  playersTable: '[data-slot="players-table"]',
  lcarsWinner: '[data-slot="podium"] [data-lcars-winner]',
  lcarsFooter: ".lcars-footer",
  // Theme-neutral registration controls (none on the default page; the
  // add-player helpers use them when visible).
  openRegistration: "[data-lcars-open-registration]",
  closeRegistration: "[data-lcars-close-registration]",
  // LCARS crew registration view and keyboard mode.
  lcarsRegistration: "body [data-lcars-registration]", // <html> has it too
  lcarsRegistrationOpen: 'html[data-lcars-registration="open"]',
  lcarsManifestCount: "[data-lcars-manifest-count]",
  lcarsManifestRow: "[data-lcars-manifest] [data-lcars-player]",
  lcarsLastRegistered: "[data-lcars-last]",
  lcarsKeyboard: "html[data-keyboard]",
  // LCARS easter eggs: data-lcars-egg="borg|klingon" on a player's row /
  // cell / podium step / manifest row; .lcars-tag after the name; a glitch
  // draws [data-glyph] over a .lcars-text (the real text stays).
  lcarsMatchCell: '[data-slot="match-log"] [data-lcars-player]',
  lcarsPodiumStep: '[data-slot="podium"] [data-lcars-player]',
  lcarsEggTag: ".lcars-tag", // relative to a marked row / cell
  lcarsNameCell: "td:nth-child(2)", // relative to a player row
  lcarsGlyph: "[data-glyph]",
  // LCARS frame details (Task 8).
  lcarsWarp: ".lcars-warp", // decorative warp cores on the select screen
  lcarsPanelLabel: "[data-lcars-side] [data-lcars-panel] > *",
  lcarsPills: ".lcars-footer .lcars-pill",
};

// Column index of "Points" in a players-table row.
const POINTS_CELL = 6;

const STORAGE_KEY = "mtg-draft-night";
const THEME_STORAGE_KEY = "mtg-draft-night-theme";
const THEME_SWITCHED_KEY = "mtg-draft-night-theme-switched";

// The theme page the current project runs the app specs against (project
// option `appPage` in playwright.config.js, or APP_PAGE in the environment).
export function appPage() {
  return (
    process.env.APP_PAGE ?? test.info().project.use.appPage ?? "default.html"
  );
}

export async function openApp(page, path = appPage()) {
  await page.goto(path);
  await page.locator(S.appReady).waitFor({ state: "attached" });
}

// Saves `name` as the chosen theme before the page loads (init script; call
// before openApp).
export async function useTheme(page, name) {
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [THEME_STORAGE_KEY, name],
  );
}

// Seeds the saved tournament state before the first page load (kept as is on
// later navigations, so the app's own saves survive). Call before goto.
export async function seedState(page, state) {
  await page.addInitScript(
    ([key, json]) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, json);
    },
    [STORAGE_KEY, JSON.stringify(state)],
  );
}

export async function savedTheme(page) {
  return page.evaluate((key) => localStorage.getItem(key), THEME_STORAGE_KEY);
}

export async function themeSwitchedFlag(page) {
  return page.evaluate((key) => sessionStorage.getItem(key), THEME_SWITCHED_KEY);
}

// The chooser card for a theme, by its label ("Default", "LCARS").
export function chooserCard(page, label) {
  return page.locator(S.chooserCard).filter({ hasText: label });
}

// Records the src of every audible <audio> play() into window.__played
// (muted plays are the core's iOS unlock). Call before openApp.
export async function recordPlayedSounds(page) {
  await page.addInitScript(() => {
    window.__played = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      if (!this.muted) window.__played.push(this.src);
      return play.apply(this, args);
    };
  });
}

export async function playedSounds(page) {
  return page.evaluate(() => window.__played);
}

export async function chooseCount(page, n) {
  if (n === 4) await page.locator(S.count4).click();
  else if (n === 8) await page.locator(S.count8).click();
  else {
    await page.locator(S.countCustom).click();
    await page.locator(S.customCountInput).fill(String(n));
    await page.locator(S.customCountConfirm).click();
  }
}

export async function skipDraft(page) {
  await page.locator(S.draftSkip).click();
  await confirm(page);
}

// Pages whose add-player form sits in a separate registration view (LCARS):
// open it before typing, close it afterwards so the tournament screen shows.
// On a page without these controls nothing happens.
async function openRegistration(page) {
  const open = page.locator(S.openRegistration);
  if (await open.isVisible()) await open.click();
}

async function closeRegistration(page) {
  const close = page.locator(S.closeRegistration);
  if (await close.isVisible()) await close.click();
}

export async function addPlayers(page, n) {
  await openRegistration(page);
  for (let i = 1; i <= n; i++) {
    await page.locator(S.playerNameInput).fill(`Player ${i}`);
    await page.locator(S.playerDeckInput).fill(`Deck ${i}`);
    await page.locator(S.addPlayerSubmit).click();
  }
  await closeRegistration(page);
}

// One player, with deck colours picked on the form's toggles ("W", "U", ...).
export async function addPlayer(page, name, deck, colors = []) {
  await openRegistration(page);
  await page.locator(S.playerNameInput).fill(name);
  await page.locator(S.playerDeckInput).fill(deck);
  for (const color of colors) {
    await page.locator(`${S.deckColorBtn}[data-color="${color}"]`).click();
  }
  await page.locator(S.addPlayerSubmit).click();
  await closeRegistration(page);
}

// Shows the core's update bar and "Tap to enable sound" bar as the core
// draws them (core/sw-client.js, core/sounds.js), without a service worker
// update or a reload mid-timer.
export async function showCoreBars(page) {
  await page.evaluate(() => {
    const update = document.createElement("div");
    update.className = "update-bar";
    update.setAttribute("role", "status");
    update.append("Update available ");
    const reload = document.createElement("button");
    reload.type = "button";
    reload.className = "btn";
    reload.dataset.action = "apply-update";
    reload.textContent = "Reload";
    update.append(reload);
    const sound = document.createElement("button");
    sound.type = "button";
    sound.className = "sound-bar";
    sound.textContent = "Tap to enable sound";
    document.body.append(update, sound);
  });
}

// Pretends the page went to the background (hidden = true) or came back.
export async function setPageHidden(page, hidden) {
  await page.evaluate((h) => {
    Object.defineProperty(document, "hidden", { value: h, configurable: true });
    Object.defineProperty(document, "visibilityState", {
      value: h ? "hidden" : "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

// Pretends the on-screen keyboard left `height` px of the window visible
// (visualViewport height), or restores the real value (height = null).
export async function stubVisualViewport(page, height) {
  await page.evaluate((h) => {
    const vv = window.visualViewport;
    if (h == null) delete vv.height;
    else Object.defineProperty(vv, "height", { value: h, configurable: true });
    vv.dispatchEvent(new Event("resize"));
  }, height);
}

export async function generateRound(page) {
  await page.locator(S.generateRound).click();
}

// Player 1 wins every pending match of the current round (in matches without
// Player 1, the first listed player wins). Locked entries and byes have no
// result buttons and are skipped.
export async function finishRound(page) {
  const entries = page.locator(S.matchEntry);
  const count = await entries.count();
  for (let i = 0; i < count; i++) {
    const entry = entries.nth(i);
    const buttons = entry.locator(`${S.entryResultBtn}:not(.draw-btn)`);
    if ((await buttons.count()) === 0) continue; // locked or bye
    if ((await entry.locator("button.active").count()) > 0) continue; // already set
    const p1 = buttons.filter({ hasText: /^Player 1$/ });
    await ((await p1.count()) ? p1 : buttons.first()).click();
  }
}

// Places an optional hook on the tournament screen, as a theme page might.
export async function addBindToTournament(page, name) {
  await page.evaluate(
    ([screen, bind]) => {
      const span = document.createElement("span");
      span.dataset.bind = bind;
      document.querySelector(screen).append(span);
    },
    [S.tournamentScreen, name],
  );
}

// The players-table row for one player.
export function playerRow(page, name) {
  return page.locator(S.playerRow).filter({ hasText: name });
}

export async function playerPoints(page, name) {
  return (
    await playerRow(page, name)
      .locator(S.playerCell)
      .nth(POINTS_CELL)
      .textContent()
  ).trim();
}

// The match-log entry of `round` that involves `player`.
export function matchEntryFor(page, round, player) {
  return page
    .locator(S.matchEntry)
    .filter({ hasText: `Round ${round}` })
    .filter({ hasText: player });
}

// The match-log entry currently opened for correction.
export function editingEntry(page) {
  return page
    .locator(S.matchEntry)
    .filter({ has: page.locator(S.entryCancelEdit) });
}

export async function confirm(page) {
  await page.locator(S.confirmOk).click();
}

export async function text(page, hook) {
  return (await page.locator(S[hook]).textContent()).trim();
}

export async function savedState(page) {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    STORAGE_KEY,
  );
}

// Records every `draftapp:*` event into window.__events as { name, detail }.
// Call before openApp (it is an init script).
const APP_EVENT_NAMES = [
  "screen:changed",
  "draft:phase-changed",
  "timer:started",
  "timer:paused",
  "timer:resumed",
  "timer:tick",
  "timer:expired",
  "round:generated",
  "result:changed",
  "player:added",
  "player:deleted",
  "player:dropped",
  "tournament:ended",
  "data:cleared",
];

export async function recordAppEvents(page) {
  await page.addInitScript((names) => {
    window.__events = [];
    for (const name of names) {
      document.addEventListener(`draftapp:${name}`, (e) =>
        window.__events.push({ name, detail: e.detail }),
      );
    }
  }, APP_EVENT_NAMES);
}

export async function appEvents(page, name) {
  return page.evaluate(
    (n) =>
      window.__events.filter((e) => !n || e.name === n).map((e) => e.detail),
    name ?? null,
  );
}
