// Smoothness that must not cost correctness: folded content is out of reach
// until opened, a removed case folds away, and a theme flip leaves nothing
// stuck mid-transition.

import { test, expect } from "./fixtures";

test("the court's words open and close in place, and are out of reach while closed", async ({ page }) => {
  await page.goto("/case/BRPT010012342023?lang=en");
  const toggle = page.getByRole("button", { name: "Court's words" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".expand[data-open='false'] p[lang='en']").first()).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".expand[data-open='true'] p[lang='en']").first()).toBeVisible();
  await toggle.click();
  await expect(page.locator(".expand[data-open='false'] p[lang='en']").first()).toBeHidden();
});

test("a removed case folds away from My cases", async ({ page }) => {
  await page.goto("/cases");
  await page.evaluate(() => {
    const at = new Date().toISOString();
    localStorage.setItem(
      "tareekh.cases",
      JSON.stringify([
        { cnr: "BRPT010012342023", title: "Ram Prasad – Shyam Lal", court: "Patna civil court", lang: "en", sample: true, savedAt: at },
        { cnr: "TSHY010045212022", title: "Lakshmi – Ravi", court: "Hyderabad", lang: "en", sample: true, savedAt: at },
      ]),
    );
  });
  await page.reload();
  const remove = page.getByRole("button", { name: /^(हटाएँ|Remove): / }).first();
  const count = await page.getByRole("button", { name: /^(हटाएँ|Remove): / }).count();
  await remove.click();
  await expect(page.getByRole("button", { name: /^(हटाएँ|Remove): / })).toHaveCount(count - 1);
});

test("a theme flip changes every colour in one frame and then lets transitions back", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/help");
  // Laptops flip the theme in the sidebar.
  await page.getByRole("radiogroup", { name: "Theme" }).first().getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.locator("html")).not.toHaveClass(/theme-switching/);
});
