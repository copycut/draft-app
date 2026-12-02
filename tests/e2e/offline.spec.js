import { test, expect } from "@playwright/test";
import { startStaticServer } from "../static-server.js";
import {
  openApp,
  chooseCount,
  skipDraft,
  addPlayers,
  generateRound,
  text,
  S,
} from "./helpers/app.js";

test.skip(({ browserName }) => browserName !== "chromium", "chromium only");

let server;
test.beforeEach(async ({ page }) => {
  server = await startStaticServer({});
  await page.addInitScript(() => {
    window.__DRAFT_APP_FORCE_SW__ = true;
  });
});
test.afterEach(async () => {
  await server.close();
});

async function waitControlled(page) {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
}

test("works offline after one visit", async ({ page, context }) => {
  await page.goto(server.url + "index.html");
  await expect(page.locator(S.chooser)).toBeVisible();
  await waitControlled(page);
  await context.setOffline(true);

  await page.reload();
  await expect(page.locator(S.chooser)).toBeVisible();
  await page.locator(S.chooserCard).filter({ hasText: "LCARS" }).click();
  await expect(page).toHaveURL(/\/lcars\.html$/);
  await expect(page.locator(S.playerCountScreen)).toBeVisible();
  // The root URL is the chooser, which now redirects to the saved theme.
  await page.goto(server.url);
  await expect(page).toHaveURL(/\/lcars\.html$/);
  await expect(page.locator(S.playerCountScreen)).toBeVisible();
  await openApp(page, server.url + "default.html");
  await expect(page.locator(S.playerCountScreen)).toBeVisible();
  await page.goto(server.url + "index.html?choose");
  await expect(page.locator(S.chooser)).toBeVisible();
});

test("new version shows update bar and only reloads on tap", async ({ page }) => {
  await openApp(page, server.url + "default.html");
  await waitControlled(page);
  await chooseCount(page, 8);
  await skipDraft(page);
  await addPlayers(page, 8);
  await generateRound(page);
  await page.locator(S.roundTimerBtn).click();
  await expect(page.locator(S.roundTimerBtn)).toHaveText("Pause");

  let navigations = 0;
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) navigations++;
  });

  server.setTransform((p, body) =>
    p.endsWith("/sw.js")
      ? body.replace(/const VERSION = "[^"]+"/, 'const VERSION = "9.99"')
      : body,
  );
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg.update();
  });
  await expect(page.locator(S.updateBar)).toBeVisible();

  await page.waitForTimeout(5000);
  expect(navigations).toBe(0);
  await expect(page.locator(S.roundTimerBtn)).toHaveText("Pause");

  const before = await text(page, "roundTimer");
  const navigated = page.waitForEvent("framenavigated", (f) => f === page.mainFrame());
  await page.locator(S.updateBarReload).click();
  await navigated;
  await page.waitForLoadState("load");
  await expect(page.locator(S.roundTimerBtn)).toHaveText("Pause");
  const toSec = (t) => t.split(":").reduce((a, n) => a * 60 + Number(n), 0);
  await expect
    .poll(async () => toSec(await text(page, "roundTimer")))
    .toBeLessThan(toSec(before));
  await page.waitForTimeout(1500);
  expect(navigations).toBe(1);
  expect(await page.evaluate(() => caches.keys())).toEqual(["draft-app-9.99"]);
});

test("update bar Reload works on the chooser (no app booted)", async ({ page }) => {
  await page.goto(server.url + "index.html?choose");
  await expect(page.locator(S.chooser)).toBeVisible();
  await waitControlled(page);

  server.setTransform((p, body) =>
    p.endsWith("/sw.js")
      ? body.replace(/const VERSION = "[^"]+"/, 'const VERSION = "9.99"')
      : body,
  );
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg.update();
  });
  await expect(page.locator(S.updateBar)).toBeVisible();

  const navigated = page.waitForEvent("framenavigated", (f) => f === page.mainFrame());
  await page.locator(S.updateBarReload).click();
  await navigated;
  await expect(page.locator(S.chooser)).toBeVisible();
  await expect.poll(() => page.evaluate(() => caches.keys())).toEqual(["draft-app-9.99"]);
});

test("first install does not reload the page", async ({ page }) => {
  let navigations = 0;
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) navigations++;
  });
  await openApp(page, server.url + "default.html");
  await waitControlled(page);
  await chooseCount(page, 8);
  await page.waitForTimeout(2000);
  expect(navigations).toBe(1); // the initial load only
  await expect(page.locator(S.draftScreen)).toBeVisible();
  await expect(page.locator(S.playerCountScreen)).toBeHidden();
});
