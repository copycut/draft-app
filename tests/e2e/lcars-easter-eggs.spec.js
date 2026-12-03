// LCARS easter eggs (lcars.html): players or decks named after the Borg or
// the Klingons are marked everywhere the theme shows them, and glitch on a
// decorative overlay while the real text stays. Runs on the lcars projects
// only (see playwright.config.js).
import { test, expect } from "@playwright/test";
import {
  S,
  openApp,
  chooseCount,
  skipDraft,
  addPlayer,
  generateRound,
  playerRow,
  playerPoints,
} from "./helpers/app.js";

const T0 = 1_700_000_000_000;

async function crew(page) {
  await openApp(page);
  await chooseCount(page, 4);
  await skipDraft(page);
  await addPlayer(page, "Hugh of Borg", "Nanoprobes");
  await addPlayer(page, "Martok", "Qo’nos Rage");
  await addPlayer(page, "Alice", "Justice");
  await addPlayer(page, "Data", "Logic"); // a round needs the full crew
}

const matchCell = (page, name) =>
  page.locator(S.lcarsMatchCell).filter({ hasText: name });
const manifestRow = (page, name) =>
  page.locator(S.lcarsManifestRow).filter({ hasText: name });

// Runs the fake clock in small steps until `locator` matches (or gives up).
async function runUntil(page, locator, maxMs = 15_000) {
  for (let t = 0; t < maxMs; t += 100) {
    if ((await locator.count()) > 0) return true;
    await page.clock.runFor(100);
  }
  return false;
}

test("assimilated and klingon markers", async ({ page }) => {
  await crew(page);

  const expected = [
    ["Hugh of Borg", "borg", "ASSIMILATED"],
    ["Martok", "klingon", "QAPLA'"],
  ];
  for (const [name, egg, tag] of expected) {
    await expect(playerRow(page, name)).toHaveAttribute("data-lcars-egg", egg);
    await expect(playerRow(page, name).locator(S.lcarsEggTag)).toHaveText(tag);
    await expect(manifestRow(page, name)).toHaveAttribute("data-lcars-egg", egg);
    await expect(manifestRow(page, name).locator(S.lcarsEggTag)).toHaveText(tag);
  }
  await expect(playerRow(page, "Alice")).not.toHaveAttribute("data-lcars-egg");
  await expect(playerRow(page, "Alice").locator(S.lcarsEggTag)).toHaveCount(0);
  await expect(manifestRow(page, "Alice")).not.toHaveAttribute("data-lcars-egg");

  await generateRound(page);
  for (const [name, egg] of expected) {
    await expect(matchCell(page, name)).toHaveAttribute("data-lcars-egg", egg);
  }
  await expect(matchCell(page, "Alice")).not.toHaveAttribute("data-lcars-egg");

  // A result brings the podium, marked the same way.
  const winBtn = page
    .locator(S.matchWinBtn)
    .filter({ hasText: /^(Hugh of Borg|Martok)$/ })
    .first();
  await expect(winBtn).toHaveCount(1); // its text is exactly the name
  await winBtn.click();
  for (const [name, egg] of expected) {
    await expect(
      page.locator(S.lcarsPodiumStep).filter({ hasText: name }),
    ).toHaveAttribute("data-lcars-egg", egg);
  }
});

test("the real name stays in the text", async ({ page }) => {
  await page.clock.install({ time: T0 });
  await crew(page);

  const row = playerRow(page, "Martok");
  const name = row.locator(S.lcarsNameCell);
  expect(await runUntil(page, name.locator(S.lcarsGlyph))).toBe(true);

  // Clock paused mid-glitch: the overlay holds glyphs, the text is real.
  const { glyph, text } = await name.evaluate((td) => {
    const tag = td.querySelector(".lcars-tag");
    return {
      glyph: td.querySelector("[data-glyph]").dataset.glyph,
      text: td.textContent.replace(tag.textContent, "").trim(),
    };
  });
  expect(text).toBe("Martok");
  expect(glyph).not.toBe("Martok");
  expect(await playerPoints(page, "Martok")).toBe("0");

  // The Borg flicker: 1-2 letters of the overlay turn into hex digits.
  const borg = playerRow(page, "Hugh of Borg").locator(S.lcarsNameCell);
  expect(await runUntil(page, borg.locator(S.lcarsGlyph))).toBe(true);
  const hex = await borg.locator(S.lcarsGlyph).getAttribute("data-glyph");
  const changed = [...hex].filter((c, i) => c !== "Hugh of Borg"[i]);
  expect(changed.length).toBeGreaterThanOrEqual(1);
  expect(changed.length).toBeLessThanOrEqual(2);
  for (const c of changed) expect(c).toMatch(/[0-9A-F]/);
  await expect(borg).toContainText("Hugh of Borg");
});

test("glitches don't move rows", async ({ page }) => {
  await page.clock.install({ time: T0 });
  await crew(page);
  await generateRound(page);

  const boxes = () =>
    page.evaluate((sel) => {
      const els = document.querySelectorAll(sel);
      return [...els].map((el) => {
        const r = el.getBoundingClientRect();
        return [r.height, r.width];
      });
    }, `${S.playerRow}, ${S.playerRow} td, ${S.matchEntry}, ${S.lcarsMatchCell}`);
  const first = await boxes();
  let sawGlyph = false;
  for (let i = 0; i < 10; i++) {
    await page.clock.runFor(600);
    sawGlyph ||= (await page.locator(S.lcarsGlyph).count()) > 0;
    const now = await boxes();
    expect(now.length).toBe(first.length);
    now.forEach(([h, w], k) => {
      expect(Math.abs(h - first[k][0])).toBeLessThanOrEqual(1);
      expect(Math.abs(w - first[k][1])).toBeLessThanOrEqual(1);
    });
  }
  expect(sawGlyph).toBe(true);
});

test("reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install({ time: T0 });
  await crew(page);
  await generateRound(page);

  for (let i = 0; i < 12; i++) {
    await page.clock.runFor(500);
    await expect(page.locator(S.lcarsGlyph)).toHaveCount(0);
  }
  await expect(playerRow(page, "Hugh of Borg")).toHaveAttribute(
    "data-lcars-egg",
    "borg",
  );
  await expect(
    playerRow(page, "Martok").locator(S.lcarsEggTag),
  ).toHaveText("QAPLA'");
  await expect(matchCell(page, "Martok")).toHaveAttribute(
    "data-lcars-egg",
    "klingon",
  );
});
