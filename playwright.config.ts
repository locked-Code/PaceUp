import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const BASE_URL = process.env.APP_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/warmup.setup.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 300_000,
  expect: { timeout: 30_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    navigationTimeout: 60_000,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: [/mobile\.spec\.ts/, /docs\.screenshots\.ts/] },
    // Phone-sized viewport on Chromium (WebKit is not installed here; this is a
// layout smoke test, not a Safari-engine test).
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
    { name: "docs", use: { ...devices["Desktop Chrome"] }, testMatch: /docs\.screenshots\.ts/ },
  ],
  webServer: {
    // prepare-e2e runs before the server starts (seeds an isolated data dir).
    command: `npx tsx tests/e2e/prepare-e2e.ts && npx next dev -p ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      DATA_DIR: ".data-e2e",
      ENABLE_DEMO_PAYMENTS: "true",
      REGISTER_RATE_LIMIT: "100",
      // Tests must never call a real model provider.
      GEMINI_API_KEY: "",
      APP_URL: BASE_URL,
      AUTH_SECRET: "e2e-only-session-secret-0123456789abcdefghijklmnop",
      NODE_ENV: "development",
    },
  },
});