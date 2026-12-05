import { defineConfig, devices } from "@playwright/test";

/**
 * E2E. Locally starts `next dev` on port 3200; set BASE_URL to run against a
 * deployed build instead (e.g. BASE_URL=https://… npm run test:e2e).
 */
const baseURL = process.env.BASE_URL ?? "http://localhost:3200";

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  use: { baseURL, ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: "npx next dev -p 3200",
        url: baseURL,
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
