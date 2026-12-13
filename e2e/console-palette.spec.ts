// The console's ⌘K palette: jump to a page, or open a case by its CNR.

import { test, expect } from "./fixtures";

test("console: Ctrl+K opens the palette and a typed CNR opens the case", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/console");
  await page.keyboard.press("Control+k");
  const box = page.getByPlaceholder(/Type a page, or a 16-character CNR/);
  await expect(box).toBeVisible();
  await box.fill("Reminders");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/console\/outbox$/);

  await page.keyboard.press("Control+k");
  await box.fill("BRPT010012342023");
  await page.getByRole("option", { name: /Open case BRPT010012342023/ }).click();
  await expect(page).toHaveURL(/\/console\/case\/BRPT010012342023/);
});
