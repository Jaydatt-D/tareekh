// Chats: a case page's "New question" opens that case's chat, the case can
// be updated from the chat, a new chat starts afresh, and older chats come
// back from the list.

import { test, expect } from "./fixtures";

test("a case's chat, an update from the chat, a new chat, and back to the old one", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("tareekh.lang", "en"));
  await page.goto("/case/BRPT010012342023?lang=en");
  await page.getByRole("link", { name: /new question/i }).click();
  await expect(page).toHaveURL(/\/\?lang=en$/);
  const latest = page.locator("[data-message]").last();
  await expect(latest).toContainText(/Your next date is \d{1,2} [A-Z][a-z]+/);

  // "Update my case": asked for the details, then a bare date is read back to save.
  const box = page.getByRole("textbox").first();
  await box.fill("update my case");
  await box.press("Enter");
  await expect(latest).toContainText(/what happened at the hearing/i);
  await box.fill("20 January");
  await box.press("Enter");
  await expect(latest).toContainText(/20 January.*save/i);
  await latest.getByRole("button", { name: /yes/i }).click();
  await expect(latest).toContainText(/Saved\. Your next date is now 20 January/i);

  // A new chat forgets that case.
  await page.getByRole("button", { name: /new chat/i }).first().click();
  await box.fill("when is my next date?");
  await box.press("Enter");
  await expect(latest).toContainText(/First tell me about your case/i);

  // Both chats are kept; the case's chat comes back as it was.
  await page.getByRole("button", { name: /^chats$/i }).click();
  const list = page.getByRole("dialog");
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await list.getByRole("button", { name: /^Ram Prasad/ }).click();
  await expect(page.locator("[data-message]").last()).toContainText(/Saved\. Your next date is now 20 January/i);
});
