import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests (npm run e2e). Playwright starts the app itself (webServer):
 * - locally: `next dev`, or reuses one already running on E2E_PORT;
 * - in CI: a production build (`next build && next start`).
 * The home-page smoke test needs no API. Flow tests (checkout, account, admin) need
 * storefront-api running: point API_URL at it (see docs/FRONTEND.md "Testing").
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
// E2E_BASE_URL or BASE_URL: an already running app (no webServer is started).
const EXTERNAL_BASE_URL = process.env.E2E_BASE_URL ?? process.env.BASE_URL;
const BASE_URL = EXTERNAL_BASE_URL ?? `http://localhost:${PORT}`;
const CI = !!process.env.CI;
// Optional: run on an installed browser instead of Playwright's own build, e.g. PW_CHANNEL=chrome.
const CHANNEL = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  workers: CI ? 1 : undefined,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], channel: CHANNEL } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: CHANNEL } },
  ],
  webServer: EXTERNAL_BASE_URL
    ? undefined
    : {
        command: CI ? `npm run build && npm run start -- --port ${PORT}` : `npm run dev -- --port ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: !CI,
        timeout: 180_000,
        env: { API_URL: process.env.API_URL ?? "http://localhost:8000" },
      },
});
