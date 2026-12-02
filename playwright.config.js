import { defineConfig } from "@playwright/test";

// The app specs run against every theme page (`appPage`, read by openApp in
// tests/e2e/helpers/app.js). Specs about pages themselves — the chooser, the
// service worker, hooks on a test page — run once per browser.
const ONCE_PER_BROWSER = /(chooser|offline|hooks)\.spec\.js$/;

const pages = [
  { name: "default", appPage: "default.html", once: true },
  { name: "lcars", appPage: "lcars.html", once: false },
];

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000, // WebKit clicks are slow under parallel load
  webServer: {
    command: "node tests/static-server.js --port 4173",
    url: "http://localhost:4173/index.html",
    reuseExistingServer: true,
  },
  use: {
    baseURL: "http://localhost:4173/",
    viewport: { width: 1180, height: 820 },
  },
  projects: ["chromium", "webkit"].flatMap((browserName) =>
    pages.map(({ name, appPage, once }) => ({
      name: `${browserName}-${name}`,
      use: { browserName, appPage },
      ...(once ? {} : { testIgnore: ONCE_PER_BROWSER }),
    })),
  ),
});
