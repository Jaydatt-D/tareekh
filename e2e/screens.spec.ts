// Screenshots of every screen, light and dark, laptop and phone, for the pull
// request that brought in The Docket redesign. Not a test of behaviour: run
// with SHOTS=1 npx playwright test --project=screens, and the pictures land in shots/.
//   SHOTS=1 npx playwright test --project=screens

import crypto from "node:crypto";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

const CASE = "BRPT010012342023";
const sizes = [
  { name: "laptop", width: 1440, height: 900, mobile: false },
  { name: "phone", width: 390, height: 844, mobile: true },
] as const;
const themes = ["light", "dark"] as const;

async function settle(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  // Let entrances and the stamp land.
  await page.waitForTimeout(900);
}

async function shot(page: Page, name: string, full = false) {
  await settle(page);
  await page.screenshot({ path: `shots/${name}.png`, fullPage: full });
}

for (const size of sizes) {
  for (const theme of themes) {
    test.describe(`${size.name} ${theme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, isMobile: size.mobile, hasTouch: size.mobile, deviceScaleFactor: 2 });
      test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "no-preference" });
        await page.addInitScript(([t]) => {
          localStorage.setItem("tareekh.lang", "en");
          localStorage.setItem("tareekh.theme", t);
        }, [theme]);
      });
      const tag = (s: string) => `${size.name}-${theme}-${s}`;

      test("public screens", async ({ page }) => {
        await page.goto("/?lang=en");
        await shot(page, tag("01-home"));

        // A question, the case read back, a yes: the answer with its case file.
        const box = page.locator("form textarea");
        await box.fill("Ram Prasad versus Shyam Lal, Patna");
        await box.press("Enter");
        await expect(page.getByRole("button", { name: /^yes$/i }).first()).toBeVisible({ timeout: 20_000 });
        await shot(page, tag("02-confirm"));
        await page.getByRole("button", { name: /^yes$/i }).first().click();
        await expect(page.locator("[data-message]").last()).toContainText(/\w/, { timeout: 20_000 });
        await shot(page, tag("03-answer"));

        await page.goto(`/case/${CASE}?lang=en`);
        await shot(page, tag("04-case"), true);
        await page.goto("/cases?lang=en");
        await shot(page, tag("05-my-cases"), true);
        await page.goto("/cases/add?lang=en");
        await shot(page, tag("06-add-case"), true);
        await page.goto("/help?lang=en");
        await shot(page, tag("07-help"), true);
        await page.goto("/how-it-works?lang=en");
        await shot(page, tag("08-how-it-works"), true);
      });

      test("console", async ({ page }) => {
        for (const [i, p] of ["", "/cases", "/conversations", "/outbox", "/assist", "/lawyers", "/system", "/usage"].entries()) {
          await page.goto(`/console${p}`);
          await shot(page, tag(`c${String(i).padStart(2, "0")}-console${p.replace("/", "-")}`), true);
        }
      });

      test("lawyer", async ({ page, request, browser }) => {
        await page.goto("/lawyer-join");
        await shot(page, tag("l00-join"));
        const enrolment = `SHOT/${crypto.randomInt(1e6)}/2020`;
        const added = await request.post("/api/v1/console/lawyers", { data: { name: "Adv. Meera Iyer", enrolment } });
        expect(added.ok()).toBe(true);
        const { invite } = await added.json();
        await page.getByLabel("Code").fill(invite.code);
        await page.getByLabel(/new password/i).fill(crypto.randomBytes(9).toString("base64url"));
        await page.getByRole("button", { name: /set password/i }).click();
        await expect(page.getByRole("heading", { name: /good to see you/i })).toBeVisible();
        void browser;
        for (const [i, p] of ["", "/cases", "/requests", "/reminders", "/volunteer"].entries()) {
          await page.goto(`/lawyer${p}`);
          await shot(page, tag(`l${String(i + 1).padStart(2, "0")}-lawyer${p.replace("/", "-")}`), true);
        }
      });
    });
  }
}
