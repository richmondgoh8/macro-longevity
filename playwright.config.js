import { defineConfig, devices } from "@playwright/test";

const port = process.env.PORT || "4174";

export default defineConfig({
  testDir: "./tests",
  testIgnore: ["tests/node/**"],
  outputDir: process.env.PW_OUTPUT_DIR || "test-results",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["html", { open: "never" }], ["github"]] : "list",
  use: {
    // Use the same Chromium binary in headed and headless runs, including font metrics.
    channel: "chromium",
    launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
    baseURL: `http://127.0.0.1:${port}`,
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `PORT=${port} python3 tests/static-server.py`,
    url: `http://127.0.0.1:${port}`,
    // Never adopt a server this run does not own: a stale or concurrently
    // stopped server otherwise fails every remaining navigation. A busy port
    // should fail loudly; concurrent runs must use their own PORT.
    reuseExistingServer: false,
  },
  projects: [
    {
      name: "desktop-chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 5"], viewport: { width: 390, height: 844 } },
    },
  ],
});
