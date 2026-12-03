// The LCARS crew registration view (lcars.html): opens on its own with an
// empty roster, keeps the keyboard flow (Return: name -> deck -> register),
// closes with DONE or once a round is generated, and switches to the compact
// layout while the on-screen keyboard is up. Runs on the lcars projects only.
import { test, expect } from "@playwright/test";
import {
  S,
  openApp,
  chooseCount,
  skipDraft,
  addPlayers,
  generateRound,
  confirm,
  stubVisualViewport,
} from "./helpers/app.js";

async function toTournament(page, players = 8) {
  await openApp(page);
  await chooseCount(page, players);
  await skipDraft(page);
}

test("opens on its own with an empty roster", async ({ page }) => {
  await toTournament(page);
  await expect(page.locator(S.lcarsRegistrationOpen)).toHaveCount(1);
  await expect(page.locator(S.lcarsRegistration)).toBeVisible();
  await expect(page.locator(S.lcarsManifestCount)).toHaveText("0 / 8 CREW");
  await expect(page.locator(S.lcarsTitle)).toHaveText("CREW REGISTRATION");
  await expect(page.locator(S.lcarsReadout)).toHaveText("ROSTER OPEN");
});

test("register keeps the view open", async ({ page }) => {
  await toTournament(page);
  await page.locator(S.playerNameInput).fill("Riker");
  await page.locator(S.playerDeckInput).fill("Bold Gambit");
  await page.locator(`${S.deckColorBtn}[data-color="R"]`).click();
  await page.locator(S.addPlayerSubmit).click();

  await expect(page.locator(S.lcarsManifestCount)).toHaveText("1 / 8 CREW");
  await expect(page.locator(S.lcarsManifestRow)).toHaveCount(1);
  await expect(page.locator(S.lcarsManifestRow)).toContainText("Riker");
  await expect(page.locator(S.playerNameInput)).toHaveValue("");
  await expect(page.locator(S.playerDeckInput)).toHaveValue("");
  await expect(page.locator(S.lcarsRegistrationOpen)).toHaveCount(1);
  await expect(page.locator(S.playerNameInput)).toBeFocused();
});

test("colour toggles keep the focus in the text field", async ({ page }) => {
  await toTournament(page);
  const name = page.locator(S.playerNameInput);
  await name.click();
  await name.pressSequentially("Data");
  await page.locator(`${S.deckColorBtn}[data-color="U"]`).click();
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("Data");
  await expect(page.locator(`${S.deckColorBtn}[data-color="U"]`)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("Return moves from name to deck, then registers", async ({ page }) => {
  await toTournament(page);
  const name = page.locator(S.playerNameInput);
  const deck = page.locator(S.playerDeckInput);
  await name.click();
  await name.pressSequentially("Worf");
  await name.press("Enter");
  await expect(deck).toBeFocused();
  await expect(page.locator(S.lcarsManifestCount)).toHaveText("0 / 8 CREW");

  await deck.pressSequentially("Honor");
  await deck.press("Enter");
  await expect(page.locator(S.lcarsManifestCount)).toHaveText("1 / 8 CREW");
  await expect(name).toBeFocused();
});

test("DONE closes, ADD CREW reopens, a round closes it", async ({ page }) => {
  await toTournament(page, 4);
  await page.locator(S.closeRegistration).click();
  await expect(page.locator(S.lcarsRegistrationOpen)).toHaveCount(0);
  await expect(page.locator(S.lcarsRegistration)).toBeHidden();
  await expect(page.locator(S.lcarsTitle)).toHaveText("TOURNAMENT OPS");

  await page.locator(S.openRegistration).click();
  await expect(page.locator(S.lcarsRegistrationOpen)).toHaveCount(1);
  await expect(page.locator(S.playerNameInput)).toBeVisible();

  await addPlayers(page, 4); // closes the view at the end
  await expect(page.locator(S.lcarsRegistrationOpen)).toHaveCount(0);
  await page.locator(S.openRegistration).click();
  await expect(page.locator(S.lcarsManifestCount)).toHaveText("4 / 4 CREW");
  await page.locator(S.closeRegistration).click();

  await generateRound(page);
  await expect(page.locator(S.lcarsRegistrationOpen)).toHaveCount(0);
  await expect(page.locator(S.openRegistration)).toBeHidden();
});

test("clear data reopens it; a reload with players keeps it closed", async ({
  page,
}) => {
  await toTournament(page);
  await addPlayers(page, 2);
  await expect(page.locator(S.lcarsRegistrationOpen)).toHaveCount(0);

  await page.locator(S.clearData).click();
  await confirm(page);
  await chooseCount(page, 8);
  await skipDraft(page);
  await expect(page.locator(S.lcarsRegistrationOpen)).toHaveCount(1);

  await addPlayers(page, 2);
  await page.reload();
  await page.locator(S.appReady).waitFor({ state: "attached" });
  await expect(page.locator(S.tournamentScreen)).toBeVisible();
  await expect(page.locator(S.lcarsRegistrationOpen)).toHaveCount(0);
  await expect(page.locator(S.openRegistration)).toBeVisible();
});

test("keyboard mode", async ({ page }) => {
  await toTournament(page);
  await page.locator(S.playerNameInput).click();
  await stubVisualViewport(page, 410);
  await expect(page.locator(S.lcarsKeyboard)).toHaveCount(1);
  await expect(page.locator(S.lcarsLastRegistered)).toBeVisible();
  for (const sel of [S.addPlayerSubmit, S.closeRegistration, S.playerDeckInput]) {
    const box = await page.locator(sel).boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(410);
  }

  await stubVisualViewport(page, null);
  await expect(page.locator(S.lcarsKeyboard)).toHaveCount(0);
  await expect(page.locator(S.lcarsLastRegistered)).toBeHidden();
});
