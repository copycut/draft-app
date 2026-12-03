// The LCARS console frame (lcars.html): header title per screen, frame
// colour per phase, no starfield, and no horizontal overflow on smaller
// iPads. Runs on the lcars projects only (see playwright.config.js).
import { test, expect } from "@playwright/test";
import {
  S,
  openApp,
  chooseCount,
  skipDraft,
  addPlayers,
  generateRound,
  finishRound,
  showCoreBars,
  setPageHidden,
} from "./helpers/app.js";

const T0 = 1_700_000_000_000;

const box = (page, selector) =>
  page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  });

const overlaps = (a, b) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// Every visible part of the console area that sticks out of the window
// (described for the failure message). Content clipped by an overflow
// ancestor (telemetry scroll, the players table) counts only for its
// visible part; the console itself must not scroll.
const outOfViewport = (page) =>
  page.evaluate((sel) => {
    const out = [];
    const consoleEl = document.querySelector(sel);
    if (consoleEl.scrollHeight - consoleEl.clientHeight > 1) {
      out.push(`console scrolls by ${consoleEl.scrollHeight - consoleEl.clientHeight}`);
    }
    for (const el of consoleEl.querySelectorAll("*")) {
      if (!el.checkVisibility()) continue;
      const r = el.getBoundingClientRect();
      let { right, bottom, left, top } = r;
      for (let p = el.parentElement; p && p !== consoleEl; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
        const c = p.getBoundingClientRect();
        right = Math.min(right, c.right);
        bottom = Math.min(bottom, c.bottom);
        left = Math.max(left, c.left);
        top = Math.max(top, c.top);
      }
      if (right - left <= 0 || bottom - top <= 0) continue;
      if (right > innerWidth + 0.5 || bottom > innerHeight + 0.5) {
        out.push(`${el.tagName}.${el.className} ${right}x${bottom}`);
      }
    }
    return out;
  }, S.lcarsConsole);

const frameColour = (page) =>
  page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--frame")
      .trim(),
  );

test("frame shows the screen title", async ({ page }) => {
  await openApp(page);
  await expect(page.locator(S.lcarsTitle)).toHaveText("CREW COMPLEMENT");
  await expect(page.locator(S.lcarsReadout)).toHaveText(/^STARDATE \d+\.\d{3}$/);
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

test("reduced motion stops decoration", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0 + 1000);
  await openApp(page);
  await chooseCount(page, 8);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.fastForward(52_000); // draft red alert

  await expect(page.locator(S.lcarsDraftAlert)).toHaveCount(1);
  expect(await frameColour(page)).toBe("#ff3b30");
  const animated = await page.evaluate((sel) => {
    const out = [];
    for (const el of [document.querySelector(sel), ...document.querySelectorAll(`${sel} *`)]) {
      for (const pseudo of [null, "::before", "::after"]) {
        const name = getComputedStyle(el, pseudo).animationName;
        if (name !== "none") out.push(`${el.className}${pseudo ?? ""}: ${name}`);
      }
    }
    return out;
  }, S.lcarsFrame);
  expect(animated).toEqual([]);
});

test("all screens fit 1024×768", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0 + 1000);
  await openApp(page);
  expect(await outOfViewport(page), "select").toEqual([]);

  await chooseCount(page, 8);
  expect(await outOfViewport(page), "draft").toEqual([]);
  await page.locator(S.draftTimerBtn).click();
  await page.clock.fastForward(61_000);
  await expect(page.locator(S.lcarsDraftBanner)).toBeVisible();
  expect(await outOfViewport(page), "draft time-out").toEqual([]);

  await skipDraft(page);
  await expect(page.locator(S.lcarsRegistrationOpen)).toHaveCount(1);
  expect(await outOfViewport(page), "registration").toEqual([]);

  await addPlayers(page, 8);
  await generateRound(page);
  await finishRound(page);
  await generateRound(page); // round 2, mid-round
  expect(await outOfViewport(page), "tournament").toEqual([]);
  await page.locator(S.roundTimerBtn).click();
  await page.clock.fastForward(3_001_000);
  await expect(page.locator(S.lcarsRoundBanner)).toBeVisible();
  expect(await outOfViewport(page), "round time-out").toEqual([]);
});

test("animations pause when hidden", async ({ page }) => {
  await openApp(page);
  const playState = () =>
    page.evaluate(
      (sel) => getComputedStyle(document.querySelector(sel)).animationPlayState,
      S.lcarsCurrentPanel,
    );
  expect(await playState()).toBe("running");
  await setPageHidden(page, true);
  expect(
    await page.evaluate(
      (sel) => getComputedStyle(document.querySelector(sel)).animationPlayState,
      S.lcarsFrame,
    ),
  ).toBe("paused");
  expect(await playState()).toBe("paused");
  await setPageHidden(page, false);
  expect(await playState()).toBe("running");
});

test("stardate advances, not while hidden", async ({ page }) => {
  await page.clock.install({ time: T0 });
  await openApp(page);
  const readout = page.locator(S.lcarsReadout);
  await expect(readout).toHaveText(/^STARDATE \d+\.\d{3}$/);
  const first = await readout.textContent();
  await page.clock.fastForward(120_000);
  await expect(readout).not.toHaveText(first);

  await setPageHidden(page, true);
  const hidden = await readout.textContent();
  await page.clock.fastForward(120_000);
  expect(await readout.textContent()).toBe(hidden);
  await setPageHidden(page, false);
  await expect(readout).not.toHaveText(hidden);
});

for (const viewport of [
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 1133, height: 744 },
]) {
  test(`core bars leave the controls free (${viewport.width}×${viewport.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openApp(page);
    await showCoreBars(page);
    const update = await box(page, S.updateBar);
    const sound = await box(page, S.soundBar);
    const controls = [
      ["title", S.lcarsTitle],
      ["readout", S.lcarsReadout],
      ["change theme", S.changeThemeLink],
      ["clear data", S.clearData],
      ["count 4", S.count4],
      ["custom", S.countCustom],
    ];
    for (const [name, selector] of controls) {
      const b = await box(page, selector);
      expect(overlaps(update, b), `update bar over ${name}`).toBe(false);
      expect(overlaps(sound, b), `sound bar over ${name}`).toBe(false);
    }
    for (const bar of [update, sound]) {
      expect(bar.right).toBeLessThanOrEqual(viewport.width);
      expect(bar.bottom).toBeLessThanOrEqual(viewport.height);
    }
  });

  test(`warp cores clear the buttons (${viewport.width}×${viewport.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openApp(page);
    await expect(page.locator(S.lcarsWarp)).toHaveCount(2);
    // The cores, their labels and the rings (wider than the core).
    const parts = page.locator(`${S.lcarsWarp}, ${S.lcarsWarp} *`);
    for (let i = 0; i < (await parts.count()); i++) {
      const w = await parts.nth(i).evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      });
      for (const hook of ["count4", "count8", "countCustom"]) {
        expect(overlaps(w, await box(page, S[hook])), `warp ${i} over ${hook}`).toBe(false);
      }
    }
  });
}

test("side panel labels stay on one line in portrait", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await openApp(page);
  await chooseCount(page, 4); // longest labels: "02-2 CARDS/PICK"
  const labels = page.locator(S.lcarsPanelLabel);
  await expect(labels).toHaveCount(5);
  const lines = await labels.evaluateAll((els) =>
    els.map((el) => {
      const lh = parseFloat(getComputedStyle(el).lineHeight);
      return Math.round(el.getBoundingClientRect().height / lh);
    }),
  );
  expect(lines).toEqual([1, 1, 1, 1, 1]);
});

test("poking the current side panel flashes it too", async ({ page }) => {
  await openApp(page);
  await chooseCount(page, 8);
  const current = page.locator(S.lcarsCurrentPanel);
  await expect(current).toHaveCount(1);
  await current.click();
  await expect(current).toHaveClass(/\blcars-panel-poke\b/);
  expect(await current.evaluate((el) => getComputedStyle(el).animationName)).toBe(
    "lcars-panel-poke",
  );
});
