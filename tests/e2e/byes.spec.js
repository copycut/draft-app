import { test, expect } from "@playwright/test";
import {
  openApp,
  chooseCount,
  skipDraft,
  addPlayers,
  generateRound,
  finishRound,
  savedState,
} from "./helpers/app.js";

test("odd pod gets one bye per round, rotating", async ({ page }) => {
  await openApp(page);
  await chooseCount(page, 7);
  await skipDraft(page);
  await addPlayers(page, 7);

  for (let round = 1; round <= 3; round++) {
    await generateRound(page);
    await finishRound(page);
  }

  const { matchLog } = await savedState(page);
  const byeRecipients = [];
  for (let round = 1; round <= 3; round++) {
    const entries = matchLog.filter((m) => m.round === round);
    expect(entries.filter((m) => m.player2Id != null)).toHaveLength(3);
    const byes = entries.filter((m) => m.player2Id === null);
    expect(byes).toHaveLength(1);
    expect(byes[0].result).toBe(byes[0].player1Id);
    byeRecipients.push(byes[0].player1Id);
  }
  expect(new Set(byeRecipients).size).toBe(3);
});
