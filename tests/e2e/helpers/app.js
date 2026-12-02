// The only place e2e selectors live. Specs go through these helpers.
export const S = {
  playerCountScreen: "#player-count-screen",
  count4: "#player-count-4-btn",
  count8: "#player-count-8-btn",
  countCustom: "#player-count-custom-btn",
  customCountInput: "#custom-count-input",
  customCountConfirm: "#custom-count-confirm",
  draftScreen: "#draft-screen",
  draftTimer: "#draft-timer-seconds",
  draftTimerBtn: "#draft-timer-btn",
  draftSkip: "#draft-skip-btn",
  tournamentScreen: "#tournament-screen",
  roundTimer: "#round-timer-seconds",
  roundTimerBtn: "#round-timer-btn",
  generateRound: "#generate-round-btn",
  pairingHint: "#pairing-hint",
  matchLog: "#match-log",
  matchEntry: "#match-log .match-entry",
  matchWinBtn: "#match-log button[data-match]",
  matchEditBtn: "#match-log button[data-edit]",
  matchDrawBtn: '#match-log button[data-result="draw"]',
  matchCancelEdit: "#match-log button[data-cancel-edit]",
  // Relative to a match entry / player row (for chained locators).
  entryResultBtn: "button[data-match]",
  entryEditBtn: "button[data-edit]",
  entryDrawBtn: 'button[data-result="draw"]',
  entryCancelEdit: "button[data-cancel-edit]",
  rowDropBtn: 'button[data-action="drop"]',
  matchBye: "#match-log .match-bye",
  playerNameInput: "#player-name-input",
  playerDeckInput: "#deck-name-input",
  addPlayerSubmit: "#add-player-form button[type=submit]",
  playerRow: "#players-tbody tr",
  playerCell: "td",
  dropBtn: '#players-tbody button[data-action="drop"]',
  droppedTag: "#players-tbody .dropped-tag",
  confirmModal: "#confirm-modal",
  confirmText: "#confirm-modal-text",
  confirmOk: "#confirm-modal-confirm",
  updateBar: ".update-bar",
  updateBarReload: '.update-bar [data-action="apply-update"]',
};

const STORAGE_KEY = "mtg-draft-night";

export async function openApp(page, path = "index.html") {
  await page.goto(path);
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

export async function addPlayers(page, n) {
  for (let i = 1; i <= n; i++) {
    await page.locator(S.playerNameInput).fill(`Player ${i}`);
    await page.locator(S.playerDeckInput).fill(`Deck ${i}`);
    await page.locator(S.addPlayerSubmit).click();
  }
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
    const buttons = entry.locator(
      "button[data-match][data-result]:not(.draw-btn)",
    );
    if ((await buttons.count()) === 0) continue; // locked or bye
    if ((await entry.locator("button.active").count()) > 0) continue; // already set
    const p1 = buttons.filter({ hasText: /^Player 1$/ });
    await ((await p1.count()) ? p1 : buttons.first()).click();
  }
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
