// The whole screen follows the language: picking one before the first
// question re-greets in it, the things to try are in it, and ?lang= opens
// the home screen in it.

import { test, expect } from "./fixtures";

const HI_GREET = "नमस्ते, मैं तारीख़ हूँ।";
const EN_GREET = "Hello, I'm Tareekh.";

test("picking English before the first question greets in English", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(HI_GREET)).toBeVisible();
  await page.getByTestId("lang-button").click();
  await page.getByRole("radio", { name: "English" }).click();
  await expect(page.getByText(EN_GREET)).toBeVisible();
  await expect(page.getByText(HI_GREET)).toHaveCount(0);
  // The things to try are all in English too.
  const tries = page.getByRole("button", { name: /^“/ });
  await expect(tries).toHaveCount(4);
  for (const l of await tries.evaluateAll((els) => els.map((e) => e.getAttribute("lang")))) expect(l).toBe("en");
});

test("?lang=en opens the home screen in English", async ({ page }) => {
  await page.goto("/?lang=en");
  await expect(page.getByText(EN_GREET)).toBeVisible();
  await expect(page.locator("form textarea")).toHaveAttribute("placeholder", /Ram Prasad vs Shyam Lal/);
});
