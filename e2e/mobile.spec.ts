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

test("mobile: each new answer is brought into view", async ({ page }) => {
  await page.goto("/");
  const ask = async (text: string) => {
    if (!(await page.locator("form input").isVisible())) await page.locator("button:has(svg.lucide-keyboard)").click();
    await page.locator("form input").fill(text);
    await page.locator("form button[type=submit]").click();
  };
  await ask("Ram Prasad vs Shyam Lal, Patna");
  await page.locator("button.bg-seal").first().click();
  const last = page.locator("[data-message]").last();
  await expect(last).toContainText("BRPT01", { timeout: 15_000 });
  await expect(last.locator("p").first()).toBeInViewport();
  await expect.poll(async () => (await last.boundingBox())!.y).toBeLessThan(300);
});
