// Light, dark or the device's setting: chosen in the header, kept across
// pages and reloads, applied before the first paint (no white flash).

import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

// Laptops pick the theme in the sidebar; phones in the header's menu.
async function chooseTheme(page: Page, name: string) {
  const side = page.getByRole("radiogroup", { name: "Theme" }).first();
  // Wait for one of the two to show before choosing, so a slow first paint doesn't pick the wrong one.
  const more = page.getByRole("button", { name: "More" });
  await expect.poll(async () => (await side.isVisible()) || (await more.isVisible())).toBe(true);
  if (await side.isVisible()) return side.getByRole("radio", { name }).click();
  await more.click();
  await page.getByRole("menuitemradio", { name }).click();
  await page.keyboard.press("Escape");
}

test("follows the device until a theme is chosen", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/help");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
});

test("the menu choice is kept across pages and reloads, and paints dark first", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/help");
  await chooseTheme(page, "Dark");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);

  // Before any script of the app runs, the page is already dark.
  const before: string[] = [];
  page.on("console", (m) => m.text().startsWith("paint:") && before.push(m.text()));
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => console.log(`paint:${document.documentElement.classList.contains("dark")}`), { once: true });
  });
  await page.goto("/how-it-works");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect.poll(() => before[0]).toBe("paint:true");
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  // The Docket's night paper: a near-black with a little green in it.
  expect(bg).toBe("rgb(17, 21, 18)");

  // Back to the device's setting.
  await chooseTheme(page, "Match device");
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  expect(await page.evaluate(() => localStorage.getItem("tareekh.theme"))).toBeNull();
});

test("the console has the same switch", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/console");
  const group = page.getByRole("radiogroup", { name: "Theme" }).first();
  await group.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(group.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
});
