import { defineConfig } from "@playwright/test";

// The app specs run against every theme page (`appPage`, read by openApp in
// tests/e2e/helpers/app.js). Specs about pages themselves — the chooser, the
// service worker, hooks on a test page — run once per browser. Specs named
// lcars-*.spec.js are about the LCARS console and run on the lcars pages only.
const ONCE_PER_BROWSER = /(chooser|offline|hooks)\.spec\.js$/;
const LCARS_ONLY = /lcars-[^/]*\.spec\.js$/;

const pages = [
  { name: "default", appPage: "default.html", testIgnore: LCARS_ONLY },
  { name: "lcars", appPage: "lcars.html", testIgnore: ONCE_PER_BROWSER },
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
    pages.map(({ name, appPage, testIgnore }) => ({
      name: `${browserName}-${name}`,
      use: { browserName, appPage },
      testIgnore,
    })),
  ),
});
