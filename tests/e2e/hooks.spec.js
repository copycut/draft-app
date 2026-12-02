import { test, expect } from "@playwright/test";
import {
  openApp,
  chooseCount,
  skipDraft,
  addPlayers,
  playerRow,
  confirm,
  savedState,
  S,
} from "./helpers/app.js";

test("minimal page works", async ({ page }) => {
  const errors = [];
  const warnings = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "warning") warnings.push(msg.text());
  });
  await page.clock.install({ time: 1_700_000_000_000 });
  await page.clock.pauseAt(1_700_000_001_000);

  await openApp(page, S.minimalPage);
  await chooseCount(page, 4);
  await skipDraft(page);

  const timerButtons = page.locator(S.roundTimerBtn);
  await expect(timerButtons).toHaveCount(2);
  await expect(timerButtons.nth(0)).toHaveText("Start");
  await expect(timerButtons.nth(1)).toHaveText("Start");

  await timerButtons.nth(1).click();
  await expect(timerButtons.nth(0)).toHaveText("Pause");
  await page.clock.fastForward(50 * 60 * 1000);
  await expect(timerButtons.nth(0)).toBeDisabled();
  await expect(timerButtons.nth(1)).toBeDisabled();

  const bodyBefore = await page.locator("body").innerHTML();
  const stateBefore = await savedState(page);
  await page.locator(S.unknownAction).click();
  expect(await page.locator("body").innerHTML()).toBe(bodyBefore);
  expect(await savedState(page)).toEqual(stateBefore);
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("not-a-core-action");

  expect(errors).toEqual([]);
});

test("add-player form keeps typing and deck colors across re-renders", async ({
  page,
}) => {
  await openApp(page);
  await chooseCount(page, 4);
  await skipDraft(page);
  await addPlayers(page, 1);

  await page.locator(S.playerNameInput).fill("Carol");
  const blue = page
    .locator(S.deckColorBtn)
    .filter({ has: page.locator('img[alt="U"]') });
  const black = page
    .locator(S.deckColorBtn)
    .filter({ has: page.locator('img[alt="B"]') });
  await blue.click();
  await expect(page.locator(S.playerNameInput)).toHaveValue("Carol");
  await black.click();
  await expect(blue).toHaveAttribute("aria-pressed", "true");
  await expect(black).toHaveAttribute("aria-pressed", "true");

  // An unrelated change re-renders every slot.
  await playerRow(page, "Player 1").locator(S.rowDeleteBtn).click();
  await confirm(page);
  await expect(page.locator(S.playerRow)).toHaveCount(0);
  await expect(page.locator(S.playerNameInput)).toHaveValue("Carol");
  await expect(blue).toHaveAttribute("aria-pressed", "true");

  await page.locator(S.playerDeckInput).fill("Dimir");
  await page.locator(S.addPlayerSubmit).click();
  await expect(playerRow(page, "Carol").locator("img")).toHaveCount(2);
  await expect(page.locator(S.playerNameInput)).toHaveValue("");
  await expect(page.locator(S.playerDeckInput)).toHaveValue("");
  await expect(blue).toHaveAttribute("aria-pressed", "false");
  await expect(black).toHaveAttribute("aria-pressed", "false");
});

test("deck-color toggle keeps keyboard focus", async ({ page }) => {
  await openApp(page);
  await chooseCount(page, 4);
  await skipDraft(page);

  const blue = page
    .locator(S.deckColorBtn)
    .filter({ has: page.locator('img[alt="U"]') });
  await blue.focus();
  await page.keyboard.press("Space");
  await expect(blue).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.activeElement?.dataset.color)).toBe(
    "U",
  );

  await page.keyboard.press("Space");
  await expect(blue).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => document.activeElement?.dataset.color)).toBe(
    "U",
  );
});
