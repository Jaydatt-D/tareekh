// A case opened from the console stays in the console: the court record,
// read-only, with none of a person's own screens around it.

import { test, expect } from "./fixtures";

test("the console opens a case inside the console, read-only, and old links lead there", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/console/case/BRPT010012342023");
  await expect(page.getByRole("heading", { level: 1, name: /Ram Prasad/ })).toBeVisible();
  await expect(page.getByText("Console · court record, read only")).toBeVisible();
  // None of a person's side: no My cases, no sign-out, no reminders, no question in their chat.
  await expect(page.getByRole("link", { name: "My cases" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  await expect(page.locator("#remind")).toHaveCount(0);
  await expect(page.locator('a[href^="/?case="]')).toHaveCount(0);
  // The console's own navigation is there.
  await expect(page.getByRole("link", { name: "Cases" }).first()).toBeVisible();

  // An old staff link is sent to the console page.
  await page.goto("/case/BRPT010012342023?lang=en&view=record");
  await expect(page).toHaveURL(/\/console\/case\/BRPT010012342023/);
});
