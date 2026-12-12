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
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /screens\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
    // Pictures of every screen for a pull request; only with SHOTS=1.
    ...(process.env.SHOTS ? [{ name: "screens", use: { ...devices["Desktop Chrome"] }, testMatch: /screens\.spec\.ts/, retries: 0 }] : []),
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
    // Every paid key is blanked too: `next start` reads .env by itself, and a
    // blank value wins over it, so browser tests never spend model, voice or
    // messaging credits. PUBLIC_BASE_URL is blanked so the server knows it is
    // local (a public URL keeps the console shut).
    env: {
      DATA_DIR: "./data-e2e",
      DATABASE_URL: "",
      CONSOLE_PASSWORD: "",
      PUBLIC_BASE_URL: "",
      CLOUDFLARE_ACCOUNT_ID: "",
      CLOUDFLARE_API_TOKEN: "",
      OPENROUTER_API_KEY: "",
      ANTHROPIC_API_KEY: "",
      SARVAM_API_KEY: "",
      ELEVENLABS_API_KEY: "",
      FIRECRAWL_API_KEY: "",
      ECOURTS_API_KEY: "",
      TWILIO_ACCOUNT_SID: "",
      TWILIO_AUTH_TOKEN: "",
      TWILIO_API_KEY_SID: "",
      TWILIO_API_KEY_SECRET: "",
      TELEGRAM_BOT_TOKEN: "",
      TTS_ORDER: "browser",
      STT_ORDER: "browser",
      NODE_NO_WARNINGS: "1",
      LOG_LEVEL: "warn",
    },
  },
});
