// The LCARS draft console (lcars.html): chips, pass direction, gauge, pack
// and pick lights, red alert and the time-out banner. Runs on the lcars
// projects only (see playwright.config.js).
import { test, expect } from "@playwright/test";
import { S, openApp, chooseCount, skipDraft, confirm } from "./helpers/app.js";

const T0 = 1_700_000_000_000;

// Frozen clock (as in timers.spec.js), then the draft for `players`.
async function startDraft(page, players = 8) {
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0 + 1000);
  await openApp(page);
  await chooseCount(page, players);
}

async function advance(page, times = 1) {
  for (let i = 0; i < times; i++) await page.locator(S.draftAdvance).click();
}

const chips = (page) => page.locator(S.lcarsChip);

test("chips and pick grid follow the draft", async ({ page }) => {
  await startDraft(page, 8);
  await expect(chips(page)).toHaveText(["PACK 1", "PICK 1", "OF 14"]);
  await expect(page.locator(S.lcarsPickCell)).toHaveCount(14);
  await expect(page.locator(S.lcarsPickCell).first()).toHaveClass(/\bnow\b/);
  await expect(page.locator(S.lcarsPickDone)).toHaveCount(0);
  await expect(page.locator(S.lcarsPackCell)).toHaveCount(3);
  await expect(page.locator(S.lcarsPackCell).first()).toHaveClass(/\bnow\b/);
  await expect(page.locator(S.lcarsPass)).toHaveAttribute("data-dir", "left");
  await expect(page.locator(S.lcarsGaugeSegment)).toHaveCount(30);
  await expect(page.locator(S.lcarsGaugeLit)).toHaveCount(30);
  await expect(page.locator(S.lcarsTelemetry)).not.toBeEmpty();

  await advance(page);
  await expect(chips(page)).toHaveText(["PACK 1", "PICK 2", "OF 14"]);
  await expect(page.locator(S.lcarsPickDone)).toHaveCount(1);
  await expect(page.locator(S.lcarsPickCell).nth(1)).toHaveClass(/\bnow\b/);
});

test("4-player mode", async ({ page }) => {
  await startDraft(page, 4);
  await expect(chips(page)).toHaveText(["PACK 1", "PICK 1", "OF 7"]);
  await expect(page.locator(S.lcarsPickCell)).toHaveCount(7);
});

test("review phase", async ({ page }) => {
  await startDraft(page, 8);
  await advance(page, 14);
  await expect(chips(page)).toHaveText(["PACK 1", "REVIEW"]);
  await expect(page.locator(S.lcarsPass)).not.toHaveAttribute("data-dir", /.*/);
  await expect(page.locator(S.lcarsPickDone)).toHaveCount(14);

  // Pack 2 passes right; pack 1 is done.
  await advance(page);
  await expect(chips(page)).toHaveText(["PACK 2", "PICK 1", "OF 14"]);
  await expect(page.locator(S.lcarsPass)).toHaveAttribute("data-dir", "right");
  await expect(page.locator(S.lcarsPackCell).first()).toHaveClass(/\bdone\b/);
  await expect(page.locator(S.lcarsPackCell).nth(1)).toHaveClass(/\bnow\b/);
});

test("gauge drains", async ({ page }) => {
  await startDraft(page, 8);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(20_000);
  await expect(page.locator(S.draftTimer)).toHaveText("40");
  await expect(page.locator(S.lcarsGaugeLit)).toHaveCount(20);
});

test("red alert at the threshold", async ({ page }) => {
  await startDraft(page, 8);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(49_000);
  await expect(page.locator(S.draftTimer)).toHaveText("11");
  await expect(page.locator(S.lcarsAnyAlert)).toHaveCount(0);

  await page.clock.runFor(1_000);
  await expect(page.locator(S.draftTimer)).toHaveText("10");
  await expect(page.locator(S.lcarsDraftAlert)).toHaveCount(1);
  await expect(page.locator(S.lcarsRedAlert)).toBeVisible();

  await page.locator(S.draftTimerBtn).click(); // pause
  await expect(page.locator(S.lcarsAnyAlert)).toHaveCount(0);
  await expect(page.locator(S.lcarsRedAlert)).toBeHidden();

  await page.locator(S.draftTimerBtn).click(); // resume
  await expect(page.locator(S.lcarsDraftAlert)).toHaveCount(1);
  await advance(page);
  await expect(page.locator(S.lcarsAnyAlert)).toHaveCount(0);
});

test("leaving the draft clears the alert", async ({ page }) => {
  await startDraft(page, 8);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(52_000);
  await expect(page.locator(S.lcarsDraftAlert)).toHaveCount(1);
  await skipDraft(page);
  await expect(page.locator(S.tournamentScreen)).toBeVisible();
  await expect(page.locator(S.lcarsAnyAlert)).toHaveCount(0);
});

test("short pick alerts at 5 s", async ({ page }) => {
  await startDraft(page, 8);
  await advance(page, 11);
  await expect(chips(page)).toHaveText(["PACK 1", "PICK 12", "OF 14"]);
  await expect(page.locator(S.draftTimer)).toHaveText("20");

  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(14_000);
  await expect(page.locator(S.draftTimer)).toHaveText("6");
  await expect(page.locator(S.lcarsAnyAlert)).toHaveCount(0);
  await page.clock.runFor(1_000);
  await expect(page.locator(S.draftTimer)).toHaveText("5");
  await expect(page.locator(S.lcarsDraftAlert)).toHaveCount(1);
});

test("time-out banner", async ({ page }) => {
  await startDraft(page, 8);
  await expect(page.locator(S.lcarsDraftBanner)).toBeHidden();
  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(61_000);
  await expect(page.locator(S.draftTimer)).toHaveText("0");
  await expect(page.locator(S.lcarsDraftBanner)).toBeVisible();
  await expect(page.locator(S.lcarsDraftBanner)).toHaveText(
    "TIME EXPIRED — PASS YOUR PACK",
  );
  await expect(page.locator(S.lcarsAnyAlert)).toHaveCount(0);
  await expect(page.locator(S.lcarsGaugeLit)).toHaveCount(0);

  await advance(page);
  await expect(page.locator(S.lcarsDraftBanner)).toBeHidden();
});

test("review time-out says review complete", async ({ page }) => {
  await startDraft(page, 8);
  await advance(page, 14);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(31_000); // pack 1 review: 30 s
  await expect(page.locator(S.lcarsDraftBanner)).toHaveText("REVIEW COMPLETE");
});

test("state survives reload", async ({ page }) => {
  await startDraft(page, 8);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(52_000);
  await expect(page.locator(S.lcarsDraftAlert)).toHaveCount(1);

  await page.reload();
  await page.locator(S.appReady).waitFor({ state: "attached" });
  await expect(page.locator(S.lcarsDraftAlert)).toHaveCount(1);
  await expect(page.locator(S.lcarsGaugeLit)).toHaveCount(
    Math.ceil((8 / 60) * 30),
  );

  await page.clock.runFor(9_000);
  await expect(page.locator(S.lcarsDraftBanner)).toBeVisible();
  await page.reload();
  await page.locator(S.appReady).waitFor({ state: "attached" });
  await expect(page.locator(S.lcarsDraftBanner)).toHaveText(
    "TIME EXPIRED — PASS YOUR PACK",
  );
  await expect(page.locator(S.lcarsAnyAlert)).toHaveCount(0);
});

test("clearing data resets the console", async ({ page }) => {
  await startDraft(page, 8);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(61_000);
  await expect(page.locator(S.lcarsDraftBanner)).toBeVisible();
  await page.locator(S.clearData).click();
  await confirm(page);
  await expect(page.locator(S.playerCountScreen)).toBeVisible();
  await expect(page.locator(S.lcarsDraftBanner)).toBeHidden();
});

for (const viewport of [
  { width: 1024, height: 768 },
  { width: 1133, height: 744 },
]) {
  test(`draft console fits ${viewport.width}×${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await startDraft(page, 8);
    for (const hook of ["draftTimerBtn", "draftAdvance", "draftSkip"]) {
      await expect(page.locator(S[hook])).toBeInViewport({ ratio: 1 });
    }
    const overflow = await page.evaluate((sel) => {
      const c = document.querySelector(sel);
      return {
        x: c.scrollWidth - c.clientWidth,
        y: c.scrollHeight - c.clientHeight,
      };
    }, S.lcarsConsole);
    expect(overflow).toEqual({ x: 0, y: 0 });
  });
}

for (const viewport of [
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
]) {
  test(`time-out banner keeps the controls in place (${viewport.width}×${viewport.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await startDraft(page, 8);
    await page.locator(S.draftTimerBtn).click();
    const tops = () =>
      Promise.all(
        ["draftTimerBtn", "draftAdvance", "draftSkip"].map((hook) =>
          page.locator(S[hook]).evaluate((el) => el.getBoundingClientRect().top),
        ),
      );
    const before = await tops();
    await page.clock.fastForward(61_000);
    await expect(page.locator(S.lcarsDraftBanner)).toBeVisible();
    const after = await tops();
    after.forEach((top, i) => expect(Math.abs(top - before[i])).toBeLessThanOrEqual(1));
  });
}

test("alert and banner are written only when they change", async ({ page }) => {
  await startDraft(page, 8);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(45_000);
  await page.evaluate((banner) => {
    window.__writes = [];
    const log = (records) =>
      records.forEach((r) => window.__writes.push(r.attributeName ?? r.type));
    new MutationObserver(log).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-lcars-alert"],
    });
    new MutationObserver(log).observe(document.querySelector(banner), {
      attributes: true,
      childList: true,
      characterData: true,
      subtree: true,
    });
  }, S.lcarsDraftBanner);

  await page.clock.runFor(5_000); // 15 -> 10: no alert yet, then on
  await expect(page.locator(S.lcarsDraftAlert)).toHaveCount(1);
  await page.clock.runFor(5_000); // 10 -> 5: still on
  expect(await page.evaluate(() => window.__writes)).toEqual(["data-lcars-alert"]);
});
