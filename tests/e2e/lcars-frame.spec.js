// The LCARS console frame (lcars.html): header title per screen, frame
// colour per phase, no starfield, and no horizontal overflow on smaller
// iPads. Runs on the lcars projects only (see playwright.config.js).
import { test, expect } from "@playwright/test";
import { S, openApp, chooseCount, skipDraft } from "./helpers/app.js";

const frameColour = (page) =>
  page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--frame")
      .trim(),
  );

test("frame shows the screen title", async ({ page }) => {
  await openApp(page);
  await expect(page.locator(S.lcarsTitle)).toHaveText("CREW COMPLEMENT");
  await expect(page.locator(S.lcarsReadout)).toHaveText(/^STARDATE \d+\.\d$/);
  await expect(page.locator(S.lcarsPanel)).toHaveCount(5);
  await expect(page.locator(S.lcarsCurrentPanel)).toHaveCount(1);

  await chooseCount(page, 8);
  await expect(page.locator(S.lcarsTitle)).toHaveText("DRAFT CONTROL");
  await expect(page.locator(S.lcarsCurrentPanel)).toHaveText("03-DRAFT");

  await skipDraft(page);
  // An empty roster opens the crew registration view first (Task 5).
  await expect(page.locator(S.lcarsTitle)).toHaveText("CREW REGISTRATION");
  await page.locator(S.closeRegistration).click();
  await expect(page.locator(S.lcarsTitle)).toHaveText("TOURNAMENT OPS");
  await expect(page.locator(S.lcarsCurrentPanel)).toHaveText("02-ROUNDS");
});

test("no starfield", async ({ page }) => {
  await openApp(page);
  await expect(page.locator(S.starfield)).toHaveCount(0);
});

test("frame colour follows the screen", async ({ page }) => {
  await openApp(page);
  await expect(page.locator(S.lcarsFrame)).toBeVisible();
  const select = await frameColour(page);
  expect(select).not.toBe("");

  await chooseCount(page, 8);
  await skipDraft(page);
  await expect(page.locator(S.tournamentScreen)).toBeVisible();
  expect(await frameColour(page)).not.toBe(select);
});

for (const viewport of [
  { width: 1024, height: 768 },
  { width: 1133, height: 744 },
]) {
  test(`fits smaller iPads (${viewport.width}×${viewport.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openApp(page);
    await expect(page.locator(S.lcarsFrame)).toBeVisible();
    for (const hook of ["count4", "count8", "countCustom"]) {
      await expect(page.locator(S[hook])).toBeInViewport({ ratio: 1 });
    }
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      const frame = document.querySelector("[data-lcars-frame]");
      return {
        root: root.scrollWidth - root.clientWidth,
        frame: frame.scrollWidth - frame.clientWidth,
      };
    });
    expect(overflow).toEqual({ root: 0, frame: 0 });
  });
}
