// Browser tests: the real app (production build) in Chromium, no API keys.
//   npm run build && npm run test:e2e
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "e2e",
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: `npx next start -p ${port}`,
    port,
    reuseExistingServer: false,
    timeout: 120_000,
    // A throwaway database, and no keys: exactly what a judge's laptop has.
    // DATABASE_URL is blanked so the tests use their own SQLite in data-e2e,
    // never the Supabase project that .env points at.
    // CONSOLE_PASSWORD too: a local .env may set one, and the console test
    // checks the open console a fresh checkout has.
    env: { DATA_DIR: "./data-e2e", DATABASE_URL: "", CONSOLE_PASSWORD: "", NODE_NO_WARNINGS: "1", LOG_LEVEL: "warn" },
  },
});
