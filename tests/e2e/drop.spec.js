import { test, expect } from "@playwright/test";
import {
  openApp,
  chooseCount,
  skipDraft,
  addPlayers,
  generateRound,
  finishRound,
  confirm,
  text,
  savedState,
  S,
} from "./helpers/app.js";

test("drop forfeits pending match and excludes player", async ({ page }) => {
  await openApp(page);
  await chooseCount(page, 8);
  await skipDraft(page);
  await addPlayers(page, 8);
  await expect(page.locator(S.dropBtn)).toHaveCount(0);

  await generateRound(page);
  await expect(page.locator(S.dropBtn)).toHaveCount(8);
  await finishRound(page);
  await generateRound(page);

  const dropRow = (name) => page.locator(S.playerRow).filter({ hasText: name });
  const dropPlayer = async (name) => {
    await dropRow(name).locator(S.rowDropBtn).click();
    await confirm(page);
  };

  // Drop a player with a pending round-2 match.
  let state = await savedState(page);
  const byName = (n) => state.players.find((p) => p.name === n);
  const dropped = byName("Player 3");
  const match = state.matchLog.find(
    (m) =>
      m.round === 2 &&
      m.player2Id != null &&
      (m.player1Id === dropped.id || m.player2Id === dropped.id),
  );
  const opponentId =
    match.player1Id === dropped.id ? match.player2Id : match.player1Id;
  const opponent = state.players.find((p) => p.id === opponentId);

  await dropRow("Player 3").locator(S.rowDropBtn).click();
  await expect(page.locator(S.confirmText)).toContainText(
    `win for ${opponent.name}`,
  );
  await confirm(page);

  state = await savedState(page);
  const after = state.matchLog.find((m) => m.id === match.id);
  expect(after.result).toBe(opponentId);
  expect(after.forfeit).toBe(dropped.id);
  await expect(page.locator(S.droppedTag)).toHaveCount(1);
  await expect(dropRow("Player 3").locator(S.rowDropBtn)).toHaveCount(0);
  await expect(page.locator(S.matchLog)).toContainText("dropped");

  // Round 3 pairs the 7 remaining players: 3 matches + a bye.
  await finishRound(page);
  await generateRound(page);
  state = await savedState(page);
  const round3 = state.matchLog.filter((m) => m.round === 3);
  expect(round3.filter((m) => m.player2Id != null)).toHaveLength(3);
  expect(round3.filter((m) => m.player2Id == null)).toHaveLength(1);
  for (const m of round3) {
    expect(m.player1Id).not.toBe(dropped.id);
    expect(m.player2Id).not.toBe(dropped.id);
  }

  // Drop down to a single active player.
  const toDrop = state.players
    .filter((p) => !p.dropped)
    .slice(1)
    .map((p) => p.name);
  for (const name of toDrop) await dropPlayer(name);
  await expect(page.locator(S.generateRound)).toBeDisabled();
  expect(await text(page, "pairingHint")).toContain("Fewer than 2 players");

  await page.reload();
  await expect(page.locator(S.droppedTag)).toHaveCount(7);
});
