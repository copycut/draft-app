import { test, expect } from "@playwright/test";
import {
  openApp,
  chooseCount,
  skipDraft,
  addPlayers,
  generateRound,
  finishRound,
  addBindToTournament,
  confirm,
  S,
} from "./helpers/app.js";

test("current-round bind follows the latest generated round", async ({
  page,
}) => {
  await openApp(page);
  await chooseCount(page, 4);
  await skipDraft(page);
  await addBindToTournament(page, "current-round");
  await addPlayers(page, 4);
  await expect(page.locator(S.currentRound)).toHaveText("");

  await generateRound(page);
  await expect(page.locator(S.currentRound)).toHaveText("1");

  await finishRound(page);
  await generateRound(page);
  await expect(page.locator(S.currentRound)).toHaveText("2");

  await page.locator(S.endTournament).click();
  await confirm(page);
  await expect(page.locator(S.currentRound)).toHaveText("2");
});
