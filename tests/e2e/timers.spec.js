import { test, expect } from "@playwright/test";
import {
  openApp,
  chooseCount,
  skipDraft,
  addPlayers,
  generateRound,
  text,
  appPage,
  recordPlayedSounds,
  playedSounds,
  confirm,
  S,
} from "./helpers/app.js";

test("draft timer counts from wall clock", async ({ page }) => {
  // Frozen time keeps the countdown deterministic.
  await page.clock.install({ time: 1_700_000_000_000 });
  await page.clock.pauseAt(1_700_000_001_000);
  await openApp(page);
  await chooseCount(page, 8);
  expect(await text(page, "draftTimer")).toBe("60");

  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(10_000);
  expect(await text(page, "draftTimer")).toBe("50");

  // The system clock jumps (device sleep): the countdown follows the wall clock.
  const now = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(now + 30_000);
  await page.clock.runFor(300);
  expect(await text(page, "draftTimer")).toBe("20");

  await page.locator(S.draftTimerBtn).click();
  expect(await text(page, "draftTimerBtn")).toBe("Resume");
  await page.clock.runFor(5_000);
  expect(await text(page, "draftTimer")).toBe("20");

  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(21_000);
  expect(await text(page, "draftTimer")).toBe("0");
  await expect(page.locator(S.draftTimerBtn)).toBeDisabled();
});

test("draft timer survives reload and resets on phase change", async ({ page }) => {
  await page.clock.install({ time: 1_700_000_000_000 });
  await page.clock.pauseAt(1_700_000_001_000);
  await openApp(page);
  await chooseCount(page, 8);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(10_000);
  expect(await text(page, "draftTimer")).toBe("50");

  await page.reload();
  expect(await text(page, "draftTimer")).toBe("50");
  expect(await text(page, "draftTimerBtn")).toBe("Pause");

  await page.clock.runFor(5_000);
  // Pick 2 lasts 50s: a reset, not the 45s left on pick 1's countdown.
  await page.locator(S.draftAdvance).click();
  expect(await text(page, "draftTimer")).toBe("50");
  expect(await text(page, "draftTimerBtn")).toBe("Start");
  await page.reload();
  expect(await text(page, "draftTimer")).toBe("50");
  expect(await text(page, "draftTimerBtn")).toBe("Start");
});

test("round timer survives reloads", async ({ page }) => {
  // Freeze time so real time spent reloading doesn't leak into the countdown.
  await page.clock.install({ time: 1_700_000_000_000 });
  await page.clock.pauseAt(1_700_000_001_000);
  await openApp(page);
  await chooseCount(page, 8);
  await skipDraft(page);
  await addPlayers(page, 8);
  await generateRound(page);
  expect(await text(page, "roundTimer")).toBe("50:00");

  await page.locator(S.roundTimerBtn).click();
  await page.clock.fastForward(300_000);
  expect(await text(page, "roundTimer")).toBe("45:00");

  await page.reload();
  await page.clock.runFor(1000);
  expect(await text(page, "roundTimer")).toBe("44:59");
  expect(await text(page, "roundTimerBtn")).toBe("Pause");

  await page.locator(S.roundTimerBtn).click();
  await page.reload();
  await page.clock.runFor(10_000);
  expect(await text(page, "roundTimer")).toBe("44:59");
  expect(await text(page, "roundTimerBtn")).toBe("Resume");

  await page.locator(S.roundTimerBtn).click();
  // fastForward: one tick is enough, and runFor would fire ~10k ticks.
  await page.clock.fastForward(2_700_000);
  expect(await text(page, "roundTimer")).toBe("0:00");
  await expect(page.locator(S.roundTimerBtn)).toBeDisabled();

  await page.reload();
  expect(await text(page, "roundTimer")).toBe("0:00");
  await expect(page.locator(S.roundTimerBtn)).toBeDisabled();
});

test("ending the tournament clears the running round-timer state", async ({
  page,
}) => {
  await openApp(page);
  await chooseCount(page, 8);
  await skipDraft(page);
  await addPlayers(page, 8);
  await generateRound(page);
  await page.locator(S.roundTimerBtn).click();
  await expect(page.locator("html")).toHaveAttribute("data-round-timer", "running");

  await page.locator(S.endTournament).click();
  await confirm(page);
  await expect(page.locator("html")).toHaveAttribute("data-round-timer", "paused");
  await page.reload();
  await page.locator(S.appReady).waitFor({ state: "attached" });
  await expect(page.locator("html")).toHaveAttribute("data-round-timer", "paused");
});

test("a reload with a running timer asks for a tap to enable sound", async ({
  page,
}) => {
  await openApp(page);
  await chooseCount(page, 8);
  await skipDraft(page);
  await addPlayers(page, 8);
  await generateRound(page);
  await expect(page.locator(S.soundBar)).toHaveCount(0);

  // Not running: nothing to ring, no bar.
  await page.reload();
  await page.locator(S.appReady).waitFor({ state: "attached" });
  await expect(page.locator(S.soundBar)).toHaveCount(0);

  await page.locator(S.roundTimerBtn).click();
  await page.reload();
  await page.locator(S.appReady).waitFor({ state: "attached" });
  await expect(page.locator(S.soundBar)).toBeVisible();
  await expect(page.locator(S.soundBar)).toHaveText("Tap to enable sound");

  await page.locator(S.soundBar).click();
  await expect(page.locator(S.soundBar)).toHaveCount(0);
  await expect(page.locator(S.roundTimerBtn)).toHaveText("Pause");
});

test("any tap after a reload unlocks sound and removes the bar", async ({
  page,
}) => {
  await openApp(page);
  await chooseCount(page, 8);
  await skipDraft(page);
  await addPlayers(page, 8);
  await generateRound(page);
  await page.locator(S.roundTimerBtn).click();
  await page.reload();
  await page.locator(S.appReady).waitFor({ state: "attached" });
  await expect(page.locator(S.soundBar)).toBeVisible();

  // A touch that isn't a user activation (like the end of a scroll) does
  // not unlock sound, so the bar stays.
  // (Playwright's evaluate counts as a gesture itself, so the browser's
  // answer is overridden for this one event, then restored.)
  await page.evaluate(() => {
    Object.defineProperty(navigator, "userActivation", {
      value: { isActive: false },
      configurable: true,
    });
    document.body.dispatchEvent(new Event("touchend", { bubbles: true }));
    delete navigator.userActivation;
  });
  await expect(page.locator(S.soundBar)).toBeVisible();

  // A tap on something that isn't a control.
  await page.locator(S.roundTimer).click();
  await expect(page.locator(S.soundBar)).toHaveCount(0);
});

test("wake lock follows running timers", async ({ page }) => {
  await page.addInitScript(() => {
    window.__wakeLockCalls = [];
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: {
        request: async () => {
          window.__wakeLockCalls.push("request");
          return {
            addEventListener() {},
            release: async () => {
              window.__wakeLockCalls.push("release");
            },
          };
        },
      },
    });
  });
  await openApp(page);
  await chooseCount(page, 8);

  await page.locator(S.draftTimerBtn).click();
  await expect
    .poll(() => page.evaluate(() => window.__wakeLockCalls))
    .toEqual(["request"]);

  await page.locator(S.draftTimerBtn).click();
  await expect
    .poll(() => page.evaluate(() => window.__wakeLockCalls))
    .toEqual(["request", "release"]);
});

test("LCARS plays a different hail on each timer expiry", async ({ page }) => {
  test.skip(appPage() !== "lcars.html", "LCARS page only");
  await page.clock.install({ time: 1_700_000_000_000 });
  await page.clock.pauseAt(1_700_000_001_000);
  await recordPlayedSounds(page);
  await openApp(page);
  await chooseCount(page, 8);

  await page.locator(S.draftTimerBtn).click();
  // fastForward: one tick expires the timer (runFor would also fire every
  // timer callback on the way).
  await page.clock.fastForward(61_000);
  await expect(page.locator(S.draftTimerBtn)).toBeDisabled();

  await page.locator(S.draftAdvance).click();
  await page.locator(S.draftTimerBtn).click();
  await page.clock.fastForward(61_000);
  await expect(page.locator(S.draftTimerBtn)).toBeDisabled();

  const hails = (await playedSounds(page)).filter((src) =>
    src.includes("/themes/lcars/sounds/hail"),
  );
  expect(hails).toHaveLength(2);
  expect(hails[0]).not.toBe(hails[1]);
});

test("the sound bar goes when the timer stops before anyone taps", async ({
  page,
}) => {
  await page.clock.install({ time: 1_700_000_000_000 });
  await openApp(page);
  await chooseCount(page, 8);
  await skipDraft(page);
  await addPlayers(page, 8);
  await generateRound(page);
  await page.locator(S.roundTimerBtn).click();
  await page.reload();
  await page.locator(S.appReady).waitFor({ state: "attached" });
  await expect(page.locator(S.soundBar)).toBeVisible();

  // The round runs out with nobody touching the iPad: nothing left to ring.
  // fastForward jumps (runFor would fire every timer callback on the way).
  await page.clock.fastForward(50 * 60 * 1000 + 1000);
  await expect(page.locator(S.soundBar)).toHaveCount(0);
});
