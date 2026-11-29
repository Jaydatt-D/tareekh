// Phone layout: the mic stays docked and nothing overflows sideways.

import { test, expect } from "./fixtures";

test("mobile: docked mic and no sideways scroll on home and case page", async ({ page }) => {
  for (const path of ["/", "/case/KLER030017452023?lang=ml"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
  await page.goto("/");
  await expect(page.getByRole("button", { name: /बोलने के लिए|Tap to speak|बोलिए/ }).first()).toBeVisible();
});
