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
  await openApp(page, server.url + "index.html");
  await waitControlled(page);
  await context.setOffline(true);

  await page.reload();
  await expect(page.locator(S.playerCountScreen)).toBeVisible();
  await page.goto(server.url);
  await expect(page.locator(S.playerCountScreen)).toBeVisible();
  await page.goto(server.url + "index.html?choose");
  await expect(page.locator(S.playerCountScreen)).toBeVisible();
});

test("new version shows update bar and only reloads on tap", async ({ page }) => {
  await openApp(page, server.url + "index.html");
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
      ? body.replace('const VERSION = "1.12"', 'const VERSION = "9.99"')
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

  await page.locator(S.updateBarReload).click();
  await page.waitForFunction(
    async () => (await caches.keys()).join() === "draft-app-9.99",
  );
  await expect(page.locator(S.roundTimerBtn)).toHaveText("Pause");
  expect(navigations).toBe(1);
  expect(await page.evaluate(() => caches.keys())).toEqual(["draft-app-9.99"]);
});
