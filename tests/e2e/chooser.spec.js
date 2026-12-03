import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  openApp,
  seedState,
  savedTheme,
  themeSwitchedFlag,
  chooserCard,
  playerRow,
  useTheme,
  recordPlayedSounds,
  playedSounds,
  chooseCount,
  text,
  S,
} from "./helpers/app.js";

// A mid-tournament save from v1.11 (round 2 running, Player 3 dropped with a
// forfeit). Its round timer ends at 1_700_003_001_000, so the clock starts
// just after it was captured.
const FIXTURE = JSON.parse(
  readFileSync(new URL("../fixtures/state-v1.11.json", import.meta.url), "utf8"),
);
const CAPTURED_AT = 1_700_000_001_000;

test("upgrade lands mid-tournament on default page", async ({ page }) => {
  await page.clock.install({ time: CAPTURED_AT });
  await seedState(page, FIXTURE);

  await page.goto("index.html");
  await expect(page).toHaveURL(/\/default\.html$/);
  await page.locator(S.appReady).waitFor({ state: "attached" });

  expect(await savedTheme(page)).toBe("default");
  await expect(page.locator(S.tournamentScreen)).toBeVisible();
  await expect(page.locator(S.matchLog)).toContainText("(Player 3 dropped)");
  await expect(page.locator(S.playerRow)).toHaveCount(8);
  await expect(page.locator(S.droppedTag)).toHaveCount(1);
  await expect(playerRow(page, "Player 3").locator(S.rowDroppedTag)).toHaveCount(1);
});

test("chooser shows with ?choose and switching keeps the tournament", async ({
  page,
}) => {
  await page.clock.install({ time: CAPTURED_AT });
  await seedState(page, FIXTURE);
  await openApp(page, "default.html");
  const standings = await page.locator(S.playerRow).allTextContents();
  expect(standings).toHaveLength(8);
  await expect(page.locator(S.roundTimerBtn)).toHaveText("Pause");

  await page.locator(S.tournamentScreen).locator(S.changeThemeLink).click();
  await expect(page).toHaveURL(/\/index\.html\?choose$/);
  await expect(page.locator(S.chooser)).toBeVisible();
  await expect(page.locator(S.chooserCard)).toHaveCount(2);

  await chooserCard(page, "LCARS").click();
  await expect(page).toHaveURL(/\/lcars\.html$/);
  await page.locator(S.appReady).waitFor({ state: "attached" });

  expect(await savedTheme(page)).toBe("lcars");
  await expect(page.locator(S.playerRow)).toHaveCount(8);
  expect(await page.locator(S.playerRow).allTextContents()).toEqual(standings);
  await expect(page.locator("html")).toHaveAttribute("data-round-timer", "running");
  await expect(page.locator(S.roundTimerBtn)).toHaveText("Pause");
  const toSec = (t) => t.split(":").reduce((a, n) => a * 60 + Number(n), 0);
  expect(toSec(await text(page, "roundTimer"))).toBeGreaterThan(0);
  // LCARS read the "just chosen" flag (for its chirp) and cleared it.
  expect(await themeSwitchedFlag(page)).toBeNull();
});

test("choosing LCARS chirps on the first tap, once", async ({ page }) => {
  await recordPlayedSounds(page);
  await page.goto("index.html?choose");
  await chooserCard(page, "LCARS").click();
  await expect(page).toHaveURL(/\/lcars\.html$/);
  await page.locator(S.appReady).waitFor({ state: "attached" });
  await chooseCount(page, 8);
  await expect
    .poll(async () => (await playedSounds(page)).filter((s) => s.endsWith("/selected.mp3")))
    .toHaveLength(1);

  // A reload is not a new choice: no chirp.
  await page.reload();
  await page.locator(S.appReady).waitFor({ state: "attached" });
  await page.locator(S.draftTimerBtn).click();
  await page.waitForTimeout(300);
  expect(
    (await playedSounds(page)).filter((s) => s.endsWith("/selected.mp3")),
  ).toHaveLength(0);
});

test("choosing the default theme leaves no switch flag behind", async ({
  page,
}) => {
  await page.goto("index.html?choose");
  await chooserCard(page, "Default").click();
  await expect(page).toHaveURL(/\/default\.html$/);
  await page.locator(S.appReady).waitFor({ state: "attached" });
  expect(await savedTheme(page)).toBe("default");
  expect(await themeSwitchedFlag(page)).toBeNull();
});

test("first visit shows chooser", async ({ page }) => {
  await page.goto("index.html");
  await expect(page.locator(S.chooser)).toBeVisible();
  await expect(page.locator(S.chooserCard)).toHaveCount(2);
  await expect(chooserCard(page, "Default")).toBeVisible();
  await expect(chooserCard(page, "LCARS")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/\/index\.html$/);
  expect(await savedTheme(page)).toBeNull();
});

test("a saved theme redirects straight to its page", async ({ page }) => {
  await useTheme(page, "lcars");
  await page.goto("index.html");
  await expect(page).toHaveURL(/\/lcars\.html$/);
  await expect(page.locator(S.playerCountScreen)).toBeVisible();
  // Redirected with replace(): index.html is not in the history, so Back
  // leaves the app instead of bouncing back into the redirect.
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

// The link may sit in the select screen (default) or in a frame around the
// screens (LCARS footer): either way it is visible on the select screen.
test("each theme page links to the chooser from the select screen", async ({
  page,
}) => {
  for (const path of ["default.html", "lcars.html"]) {
    await openApp(page, path);
    await expect(page.locator(S.playerCountScreen)).toBeVisible();
    await expect(
      page.locator(S.changeThemeLink).filter({ visible: true }),
    ).toHaveCount(1);
  }
});
