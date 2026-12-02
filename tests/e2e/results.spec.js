import { test, expect } from "@playwright/test";
import {
  openApp,
  chooseCount,
  skipDraft,
  addPlayers,
  generateRound,
  finishRound,
  savedState,
  S,
} from "./helpers/app.js";

test("past result can be corrected", async ({ page }) => {
  await openApp(page);
  await chooseCount(page, 8);
  await skipDraft(page);
  await addPlayers(page, 8);
  await generateRound(page);
  await finishRound(page);
  await generateRound(page);

  const state = await savedState(page);
  const p1 = state.players.find((p) => p.name === "Player 1").id;
  const round1Result = async () =>
    (await savedState(page)).matchLog.find(
      (m) => m.round === 1 && (m.player1Id === p1 || m.player2Id === p1),
    ).result;
  const p1Points = async () =>
    (
      await page
        .locator(S.playerRow)
        .filter({ hasText: "Player 1" })
        .locator(S.playerCell)
        .nth(6)
        .textContent()
    ).trim();
  const round1Entry = () =>
    page
      .locator(S.matchEntry)
      .filter({ hasText: "Round 1" })
      .filter({ hasText: "Player 1" });
  const editing = () =>
    page.locator(S.matchEntry).filter({ has: page.locator(S.entryCancelEdit) });

  // Past rounds are locked text, not result buttons.
  await expect(round1Entry().locator(S.entryResultBtn)).toHaveCount(0);
  await expect(round1Entry()).toContainText("won");
  expect(await round1Result()).toBe(p1);
  expect(await p1Points()).toBe("3");

  // Tapping opens the editor: both players, Draw and Cancel.
  await round1Entry().locator(S.entryEditBtn).click();
  await expect(editing().locator(S.entryResultBtn)).toHaveCount(3);
  await expect(editing().locator(S.entryCancelEdit)).toHaveCount(1);

  await editing().locator(S.entryCancelEdit).click();
  await expect(round1Entry().locator(S.entryResultBtn)).toHaveCount(0);
  expect(await round1Result()).toBe(p1);

  await round1Entry().locator(S.entryEditBtn).click();
  await editing().locator(S.entryDrawBtn).click();
  expect(await round1Result()).toBe("draw");
  expect(await p1Points()).toBe("1");
  await expect(round1Entry()).toContainText("Draw");

  // Re-tapping the active Draw while editing keeps it; never back to pending.
  await round1Entry().locator(S.entryEditBtn).click();
  await editing().locator(S.entryDrawBtn).click();
  expect(await round1Result()).toBe("draw");
});
