// Accessibility: no serious or critical axe violations on the main pages.

import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./fixtures";

const PAGES = ["/", "/case/BRPT010012342023?lang=hi", "/case/TSHY010045212022?lang=te", "/cases", "/help", "/how-it-works", "/console", "/console/case/BRPT010012342023"];

for (const path of PAGES) {
  test(`axe: ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target} ${n.any[0]?.message ?? ""}`))).toEqual([]);
  });
}

// The sign-in screen, with its "make a new account?" question open, light and dark.
for (const theme of ["light", "dark"] as const) {
  test(`axe: sign-in (${theme})`, async ({ page }) => {
    await page.request.delete("/api/v1/account");
    await page.addInitScript((t) => localStorage.setItem("tareekh.theme", t), theme);
    await page.goto("/?lang=en");
    await page.getByLabel("Your ID").fill(`nobody${Date.now().toString(36)}`);
    await page.getByLabel("Your name").fill("Asha");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("button", { name: "Yes, make my account" })).toBeVisible();
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target} ${n.any[0]?.message ?? ""}`))).toEqual([]);
  });
}

// The same pages in dark mode: every text colour must still pass contrast.
for (const path of PAGES) {
  test(`axe (dark): ${path}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("tareekh.theme", "dark"));
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target} ${n.any[0]?.message ?? ""}`))).toEqual([]);
  });
}
