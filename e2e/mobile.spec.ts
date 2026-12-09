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

// The smallest phones (320 px is also the WCAG reflow width) with system
// text at 125%: every page still fits the screen, in long-word languages too.
test("small phone with large text: nothing runs off the screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  for (const path of ["/", "/cases", "/help", "/how-it-works", "/case/KLER030017452023?lang=ml", "/case/DLND010009872019?lang=en", "/case/TSHY010045212022?lang=te"]) {
    await page.goto(path);
    await page.addStyleTag({ content: "html{font-size:125%!important}" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});
