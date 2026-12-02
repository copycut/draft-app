import { test, expect } from "@playwright/test";
import {
  openApp,
  chooseCount,
  skipDraft,
  addPlayers,
  generateRound,
  confirm,
  recordAppEvents,
  appEvents,
  S,
} from "./helpers/app.js";

test("the core emits draftapp:* events for each change", async ({ page }) => {
  await page.clock.install({ time: 1_700_000_000_000 });
  await page.clock.pauseAt(1_700_000_001_000);
  await recordAppEvents(page);
  await openApp(page);
  expect(await appEvents(page)).toEqual([]); // nothing on initial load

  await chooseCount(page, 8);
  expect(await appEvents(page, "screen:changed")).toEqual([
    { from: "select", to: "draft" },
  ]);
  expect(await appEvents(page, "draft:phase-changed")).toEqual([
    { pack: 1, pick: 1, phase: "pick" },
  ]);
  expect(
    (await page.evaluate(() => window.__events.map((e) => e.name))).slice(0, 2),
  ).toEqual(["screen:changed", "draft:phase-changed"]);

  await page.locator(S.draftTimerBtn).click();
  expect(await appEvents(page, "timer:started")).toEqual([{ timer: "draft" }]);

  await page.locator(S.draftTimerBtn).click();
  expect(await appEvents(page, "timer:paused")).toEqual([{ timer: "draft" }]);
  await page.locator(S.draftTimerBtn).click();
  expect(await appEvents(page, "timer:resumed")).toEqual([{ timer: "draft" }]);

  await page.clock.runFor(3_000);
  const ticks = await appEvents(page, "timer:tick");
  expect(ticks).toEqual([
    { timer: "draft", remaining: 59 },
    { timer: "draft", remaining: 58 },
    { timer: "draft", remaining: 57 },
  ]);

  await page.locator('[data-action="advance-draft"]').click();
  expect((await appEvents(page, "draft:phase-changed")).at(-1)).toEqual({
    pack: 1,
    pick: 2,
    phase: "pick",
  });

  await page.locator(S.draftTimerBtn).click();
  await page.clock.runFor(61_000);
  expect(await appEvents(page, "timer:expired")).toEqual([{ timer: "draft" }]);

  await skipDraft(page);
  expect(await appEvents(page, "screen:changed")).toEqual([
    { from: "select", to: "draft" },
    { from: "draft", to: "tournament" },
  ]);

  await addPlayers(page, 8);
  expect(await appEvents(page, "player:added")).toHaveLength(8);

  await generateRound(page);
  const [round] = await appEvents(page, "round:generated");
  expect(round.round).toBe(1);
  expect(round.pairs).toHaveLength(4);
  expect(round.bye).toBeNull();

  await page.locator(S.matchWinBtn).first().click();
  const [changed] = await appEvents(page, "result:changed");
  expect(changed.previous).toBeNull();
  expect(changed.result).toBeTruthy();
  expect(changed.matchId).toBeTruthy();

  await page.locator(S.dropBtn).first().click();
  await confirm(page);
  const dropped = await appEvents(page, "player:dropped");
  expect(dropped).toHaveLength(1);
  expect(dropped[0].playerId).toBeTruthy();

  await page.locator(S.endTournament).click();
  await confirm(page);
  expect(await appEvents(page, "tournament:ended")).toEqual([{}]);

  await page.locator('[data-action="clear-data"]').click();
  await confirm(page);
  expect(await appEvents(page, "data:cleared")).toEqual([{}]);
  expect((await appEvents(page, "screen:changed")).at(-1)).toEqual({
    from: "tournament",
    to: "select",
  });
});
