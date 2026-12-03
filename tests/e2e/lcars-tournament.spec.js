// The LCARS tournament console (lcars.html): deck colour band, match log
// states, round red alert, mission complete, and one-line rows. Runs on the
// lcars projects only (see playwright.config.js).
import { test, expect } from "@playwright/test";
import {
  S,
  openApp,
  chooseCount,
  skipDraft,
  addPlayer,
  addPlayers,
  generateRound,
  finishRound,
  confirm,
  playerRow,
  playerPoints,
  matchEntryFor,
} from "./helpers/app.js";

const T0 = 1_700_000_000_000;

async function toTournament(page, players = 4) {
  await openApp(page);
  await chooseCount(page, players);
  await skipDraft(page);
}

test("colour band per player", async ({ page }) => {
  await toTournament(page);
  await addPlayer(page, "Troi", "Empathy", ["G", "W"]);
  await addPlayer(page, "Data", "Logic");

  const band = (name) => playerRow(page, name).locator(S.lcarsBandCell);
  await expect(band("Troi")).toHaveCount(2);
  await expect(band("Troi").nth(0)).toHaveClass("W");
  await expect(band("Troi").nth(1)).toHaveClass("G");
  await expect(band("Data")).toHaveCount(1);
  await expect(band("Data").nth(0)).toHaveClass("none");
});

test("table keeps the core columns", async ({ page }) => {
  await toTournament(page);
  await addPlayers(page, 4);
  await generateRound(page);
  expect(await playerPoints(page, "Player 1")).toBe("0");
  await finishRound(page);
  expect(await playerPoints(page, "Player 1")).toBe("3");
});

test("pending matches breathe", async ({ page }) => {
  await toTournament(page);
  await addPlayers(page, 4);
  await generateRound(page);
  await expect(page.locator(S.matchEntry)).toHaveCount(2);
  await expect(page.locator(S.matchPending)).toHaveCount(2);

  const entry = matchEntryFor(page, 1, "Player 1");
  await entry.locator(S.entryResultBtn).filter({ hasText: /^Player 1$/ }).click();
  await expect(entry).not.toHaveClass(/\bpending\b/);
  await expect(page.locator(S.matchPending)).toHaveCount(1);
});

test("round red alert in the last minute", async ({ page }) => {
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0 + 1000);
  await toTournament(page);
  await addPlayers(page, 4);
  await generateRound(page);
  await expect(page.locator(S.roundTimer)).toHaveText("50:00");

  await page.locator(S.roundTimerBtn).click();
  await page.clock.fastForward(2_939_000);
  await expect(page.locator(S.roundTimer)).toHaveText("1:01");
  await expect(page.locator(S.lcarsAnyAlert)).toHaveCount(0);

  await page.clock.runFor(1_000);
  await expect(page.locator(S.roundTimer)).toHaveText("1:00");
  await expect(page.locator(S.lcarsRoundAlert)).toHaveCount(1);
  await expect(page.locator(S.lcarsRedAlert)).toBeVisible();

  await page.locator(S.roundTimerBtn).click(); // pause
  await expect(page.locator(S.lcarsAnyAlert)).toHaveCount(0);
  await page.locator(S.roundTimerBtn).click(); // resume
  await expect(page.locator(S.lcarsRoundAlert)).toHaveCount(1);

  await page.clock.runFor(61_000);
  await expect(page.locator(S.roundTimer)).toHaveText("0:00");
  await expect(page.locator(S.lcarsAnyAlert)).toHaveCount(0);
  await expect(page.locator(S.lcarsRoundBanner)).toHaveText(
    "ROUND TIME EXPIRED",
  );
  await expect(page.locator(S.lcarsDraftBanner)).toBeHidden();

  // The next round resets the timer and hides the banner.
  await finishRound(page);
  await generateRound(page);
  await expect(page.locator(S.lcarsRoundBanner)).toBeHidden();
});

test("readout follows the tournament", async ({ page }) => {
  await toTournament(page);
  await expect(page.locator(S.lcarsReadout)).toHaveText("ROSTER OPEN");
  await addPlayers(page, 4);
  await generateRound(page);
  await expect(page.locator(S.lcarsReadout)).toHaveText("ROUND 1 · 4 CREW");
  await finishRound(page);
  await generateRound(page);
  await expect(page.locator(S.lcarsReadout)).toHaveText("ROUND 2 · 4 CREW");

  await playerRow(page, "Player 4").locator(S.rowDropBtn).click();
  await confirm(page);
  await expect(page.locator(S.lcarsReadout)).toHaveText("ROUND 2 · 3 CREW");
});

test("mission complete", async ({ page }) => {
  await toTournament(page);
  await addPlayers(page, 4);
  await generateRound(page);
  await finishRound(page);
  await expect(page.locator(S.lcarsWinner)).toHaveCount(0);

  await page.locator(S.endTournament).click();
  await confirm(page);
  await expect(page.locator(S.lcarsReadout)).toHaveText("MISSION COMPLETE");
  await expect(page.locator(S.lcarsWinner)).toHaveCount(1);
  await expect(page.locator(S.lcarsWinner)).toContainText("Player 1");

  await page.reload();
  await page.locator(S.appReady).waitFor({ state: "attached" });
  await expect(page.locator(S.lcarsReadout)).toHaveText("MISSION COMPLETE");
});

test("twelve long names stay on one line", async ({ page }) => {
  await toTournament(page, 12);
  for (let i = 1; i <= 12; i++) {
    await addPlayer(
      page,
      `Player ${i} With A Very Long Name Indeed`,
      `Deck ${i} With An Even Longer Name`,
      ["W", "U", "B", "R", "G"],
    );
  }
  const rows = page.locator(S.playerRow);
  await expect(rows).toHaveCount(12);

  const heights = await rows.evaluateAll((trs) =>
    trs.map((tr) => tr.getBoundingClientRect().height),
  );
  for (const h of heights) expect(Math.abs(h - heights[0])).toBeLessThanOrEqual(1);

  const table = page.locator(S.playersTable);
  const { scrollHeight, clientHeight } = await table.evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }));
  expect(scrollHeight).toBeGreaterThan(clientHeight);

  const tableBox = await table.boundingBox();
  const footerBox = await page.locator(S.lcarsFooter).boundingBox();
  expect(tableBox.y + tableBox.height).toBeLessThanOrEqual(footerBox.y);
});

test("pairing hint fits at 1024×768, also with the time-out banner", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0 + 1000);
  await toTournament(page, 8);
  await addPlayers(page, 8);
  await generateRound(page);
  await finishRound(page);
  await generateRound(page);

  const clipped = () =>
    page.locator(S.pairingHint).evaluate((el) =>
      el.checkVisibility() && el.textContent.trim()
        ? el.scrollHeight - el.clientHeight > 1 || el.scrollWidth - el.clientWidth > 1
        : false,
    );
  expect(await clipped()).toBe(false);

  await page.locator(S.roundTimerBtn).click();
  await page.clock.fastForward(3_001_000);
  await expect(page.locator(S.lcarsRoundBanner)).toBeVisible();
  expect(await clipped()).toBe(false);
  // The command row's buttons stay inside the window.
  for (const hook of ["generateRound", "roundTimerBtn", "endTournament"]) {
    await expect(page.locator(S[hook])).toBeInViewport({ ratio: 1 });
  }
});

test("round banner is written only when it changes", async ({ page }) => {
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0 + 1000);
  await toTournament(page);
  await addPlayers(page, 4);
  await generateRound(page);
  await page.locator(S.roundTimerBtn).click();
  await page.clock.fastForward(2_930_000);
  await page.evaluate((banner) => {
    window.__writes = [];
    new MutationObserver((records) =>
      records.forEach((r) => window.__writes.push(r.attributeName ?? r.type)),
    ).observe(document.querySelector(banner), {
      attributes: true,
      childList: true,
      characterData: true,
      subtree: true,
    });
  }, S.lcarsRoundBanner);
  await page.clock.runFor(5_000);
  expect(await page.evaluate(() => window.__writes)).toEqual([]);
});

// Names stay readable: at iPad sizes the name cell shows at least ~8
// characters, even with an egg tag or the Dropped tag beside it.
for (const viewport of [
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
]) {
  test(`players table keeps names readable at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await toTournament(page, 8);
    await addPlayer(page, "Hugh of Borg", "Cube Aggro", ["G"]);
    await addPlayer(page, "Worf", "Qo’nos Rage", ["R", "B"]);
    await addPlayer(page, "Jean-Luc Picard", "Enterprise", ["W", "U"]);
    for (let i = 4; i <= 8; i += 1) await addPlayer(page, `Player ${i}`, `Deck ${i}`);
    await generateRound(page);
    await playerRow(page, "Player 4").locator(S.rowDropBtn).click();
    await confirm(page);
    await expect(playerRow(page, "Player 4").locator(S.rowDroppedTag)).toBeVisible();

    // width: room the cell leaves its text beside the tags and band (a
    // short name like "Worf" needs less than it gets); floor: `sample`
    // set in the text's own font.
    const measure = (name, column, sample) =>
      playerRow(page, name)
        .locator(`td:nth-child(${column}) .lcars-text`)
        .evaluate((el, s) => {
          const cell = el.parentElement;
          const gap = parseFloat(getComputedStyle(cell).columnGap) || 0;
          const others = [...cell.children].filter((c) => c !== el);
          const width =
            cell.clientWidth - others.reduce((sum, c) => sum + c.offsetWidth + gap, 0);
          const probe = document.createElement("span");
          probe.className = "lcars-text";
          probe.textContent = s;
          Object.assign(probe.style, { position: "absolute", visibility: "hidden" });
          cell.append(probe);
          const floor = probe.scrollWidth;
          probe.remove();
          return { width: Math.floor(width), floor };
        }, sample);

    for (const name of ["Hugh of Borg", "Jean-Luc Picard", "Worf", "Player 4"]) {
      const { width, floor } = await measure(name, 2, "JEAN-LUC");
      expect(width, `${name} name cell`).toBeGreaterThanOrEqual(floor);
    }
    for (const name of ["Hugh of Borg", "Worf", "Jean-Luc Picard"]) {
      const { width, floor } = await measure(name, 3, "DECK ");
      expect(width, `${name} deck cell`).toBeGreaterThanOrEqual(floor);
    }
    await page.screenshot({
      path: `.superpowers/sdd/2026-12-03-lcars-console/screens/final-players-${viewport.width}x${viewport.height}-${test.info().project.name}.png`,
    });
  });
}
