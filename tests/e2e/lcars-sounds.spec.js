// LCARS console sounds: one sound per tap (priority SELECTED > ADVANCE /
// REGISTERED > TAP), one red-alert sound per alert. Runs on the lcars
// projects only.
import { test, expect } from "@playwright/test";
import {
  S,
  openApp,
  chooseCount,
  skipDraft,
  recordPlayedSounds,
  playedSounds,
} from "./helpers/app.js";

const named = (name) => (list) => list.filter((s) => s.endsWith(`/themes/lcars/sounds/${name}`));

async function start(page) {
  await page.clock.install({ time: 1_700_000_000_000 });
  await page.clock.pauseAt(1_700_000_001_000);
  await recordPlayedSounds(page);
  await openApp(page);
  await chooseCount(page, 8);
}

test("one sound per tap: Next Pick plays only the advance sound", async ({ page }) => {
  await start(page);
  const before = (await playedSounds(page)).length;
  await page.locator(S.draftAdvance).click();
  await expect.poll(async () => (await playedSounds(page)).length).toBeGreaterThan(before);
  await page.waitForTimeout(100);
  const played = (await playedSounds(page)).slice(before);
  expect(played).toHaveLength(1);
  expect(named("advance.wav")(played)).toHaveLength(1);
});

test("tap beep on other buttons", async ({ page }) => {
  await start(page);
  const before = (await playedSounds(page)).length;
  await page.locator(S.draftTimerBtn).click();
  await expect.poll(async () => (await playedSounds(page)).length).toBeGreaterThan(before);
  await page.waitForTimeout(100);
  const played = (await playedSounds(page)).slice(before);
  expect(played).toHaveLength(1);
  expect(named("tap.wav")(played)).toHaveLength(1);
});

test("red alert sounds once, not again on pause and resume", async ({ page }) => {
  await start(page);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.fastForward(52_000); // 8 s left: inside the 10 s window
  await expect(page.locator("html")).toHaveAttribute("data-lcars-alert", "draft");
  await expect.poll(async () => named("alert.wav")(await playedSounds(page)).length).toBe(1);

  await page.locator(S.draftTimerBtn).click(); // pause: alert clears
  await expect(page.locator("html")).not.toHaveAttribute("data-lcars-alert", /.+/);
  await page.locator(S.draftTimerBtn).click(); // resume inside the window
  await expect(page.locator("html")).toHaveAttribute("data-lcars-alert", "draft");
  await page.clock.fastForward(1_000);
  expect(named("alert.wav")(await playedSounds(page))).toHaveLength(1);

  await page.clock.fastForward(10_000); // expires: hail as before
  await expect(page.locator(S.draftTimerBtn)).toBeDisabled();
  const played = await playedSounds(page);
  expect(named("alert.wav")(played)).toHaveLength(1);
  expect(played.filter((s) => s.includes("/sounds/hail"))).toHaveLength(1);
});

test("registering a player plays one registered chirp", async ({ page }) => {
  await start(page);
  await skipDraft(page);
  await page.locator(S.playerNameInput).fill("Ada");
  await page.locator(S.playerDeckInput).fill("Deck");
  const before = (await playedSounds(page)).length;
  await page.locator(S.addPlayerSubmit).click();
  await expect.poll(async () => named("registered.wav")(await playedSounds(page)).length).toBe(1);
  await page.waitForTimeout(100);
  const after = (await playedSounds(page)).slice(before);
  expect(after).toHaveLength(1);
});

test("red alert sounds again on the next pick after advancing during an alert", async ({ page }) => {
  await start(page);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.fastForward(52_000); // 8 s left: inside the 10 s window
  await expect(page.locator("html")).toHaveAttribute("data-lcars-alert", "draft");
  await expect.poll(async () => named("alert.wav")(await playedSounds(page)).length).toBe(1);

  await page.locator(S.draftAdvance).click(); // Next Pick during the alert
  await expect(page.locator("html")).not.toHaveAttribute("data-lcars-alert", /.+/);
  await page.locator(S.draftTimerBtn).click(); // start the next pick
  for (let i = 0; i < 120; i += 1) {
    if (await page.locator("html").getAttribute("data-lcars-alert")) break;
    await page.clock.fastForward(1_000);
  }
  await expect(page.locator("html")).toHaveAttribute("data-lcars-alert", "draft");
  await expect.poll(async () => named("alert.wav")(await playedSounds(page)).length).toBe(2);
});

test("tapping a side panel plays exactly one panel burble", async ({ page }) => {
  await start(page);
  const before = (await playedSounds(page)).length;
  await page.locator(S.lcarsPanel).nth(1).click();
  await expect.poll(async () => (await playedSounds(page)).length).toBeGreaterThan(before);
  await page.waitForTimeout(100);
  const played = (await playedSounds(page)).slice(before);
  expect(played).toHaveLength(1);
  expect(played[0]).toMatch(/\/themes\/lcars\/sounds\/panel-2\.wav$/);
});
