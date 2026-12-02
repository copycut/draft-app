import { defineConfig } from "@playwright/test";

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
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
