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

test("mobile: each new answer is brought into view", async ({ page }) => {
  await page.goto("/");
  const ask = async (text: string) => {
    if (!(await page.locator("form input").isVisible())) await page.locator("button:has(svg.lucide-keyboard)").click();
    await page.locator("form input").fill(text);
    await page.locator("form button[type=submit]").click();
  };
  await ask("Ram Prasad vs Shyam Lal, Patna");
  await page.getByRole("button", { name: /^(Yes, that.s right|हाँ, सही है)$/ }).click();
  const last = page.locator("[data-message]").last();
  await expect(last).toContainText("BRPT01", { timeout: 15_000 });
  await expect(last.locator("p").first()).toBeInViewport();
  await expect.poll(async () => (await last.boundingBox())!.y).toBeLessThan(300);
});

test("small phone: the Telegram control fits, linked and unlinked", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  for (const linked of [false, true]) {
    await page.unrouteAll();
    await page.route("**/api/v1/link", (r) =>
      r.request().method() === "GET" ? r.fulfill({ json: { linked, bot: "TareekhTestBot" } }) : r.fulfill({ json: { token: "tok", digits: "123456", bot: "TareekhTestBot", botUrl: "https://t.me/TareekhTestBot?start=tok", expiresAt: new Date(Date.now() + 600_000).toISOString() } }),
    );
    await page.goto("/case/BRPT010012342023?lang=hi");
    if (!linked) await page.getByRole("button", { name: "Telegram पर जारी रखें" }).click();
    await expect(page.getByText(linked ? "Telegram से जुड़ा ✓" : "10 मिनट तक चलेगा").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, linked ? "linked" : "unlinked").toBeLessThanOrEqual(1);
  }
});
