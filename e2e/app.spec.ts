// The litigant's flow in a real browser, with no keys: tap a sample
// sentence, confirm, hear the answer, ask follow-ups, set a reminder.

import { test, expect } from "./fixtures";

test("home: ten languages, a sample sentence, read-back, answer and case file", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("lang-button").click();
  const langs = page.getByRole("radiogroup", { name: /^(भाषा चुनें|Choose language)$/ }).getByRole("radio");
  await expect(langs).toHaveCount(11); // Auto + 10 languages
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.getByRole("button", { name: /Ram Prasad versus Shyam Lal/ }).click();
  await expect(page.getByText(/राम प्रसाद/).first()).toBeVisible();
  await page.getByRole("button", { name: "हाँ, सही है" }).first().click();

  // The case shows as a card in the conversation; the full file opens on request.
  await expect(page.getByRole("article").last()).toContainText("पटना");
  await page.getByRole("button", { name: "पूरा केस देखें" }).last().click();
  const file = page.getByRole("dialog").getByRole("article");
  await expect(file).toContainText("पटना");
  await expect(file).toContainText("सुनवाई के दिन");
  await expect(file).toContainText("कोर्ट रूम 4");
  await expect(file).toContainText("₹500");
});

test("follow-up chip and 'explain this order' button", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Ram Prasad versus Shyam Lal/ }).click();
  await page.getByRole("button", { name: "हाँ, सही है" }).first().click();
  await page.getByRole("button", { name: "पूरा केस देखें" }).last().click();
  await page.getByRole("button", { name: "यह आदेश समझाइए" }).click();
  await expect(page.getByText(/आसान शब्दों में/).filter({ visible: true }).last()).toBeVisible();
});

test("Telugu: pick the language and finish a conversation in it", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("lang-button").click();
  await page.getByRole("radio", { name: "తెలుగు" }).click();
  await page.getByRole("button", { name: /రాము వర్సెస్ సుబ్బయ్య/ }).click();
  await page.getByRole("button", { name: "అవును, సరే" }).first().click();
  await expect(page.getByRole("article").last()).toContainText("హైదరాబాద్");
});

test("case page: plain-words order, hearing-day help, reminders on Telegram", async ({ page }) => {
  // No bot in the browser tests: stand one in, so the Telegram card shows.
  await page.route("**/api/v1/link", (r) => r.fulfill({ json: { linked: false, bot: "TareekhTestBot" } }));
  await page.goto("/case/BRPT010012342023?lang=en");
  await expect(page.getByText("On the hearing day").first()).toBeVisible();
  await expect(page.getByText(/court room 4/)).toBeVisible();
  await expect(page.getByText(/cost of ₹500, to be paid to the side that filed the case/)).toBeVisible();
  // Reminders come on Telegram: no phone number, WhatsApp or call to choose.
  await expect(page.getByRole("button", { name: "Continue on Telegram" })).toBeVisible();
  await expect(page.locator("#phone")).toHaveCount(0);
  await expect(page.getByText("WhatsApp")).toHaveCount(0);
});

test("console overview and reminders load", async ({ page }) => {
  await page.goto("/console");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await page.goto("/console/outbox");
  await expect(page.locator("body")).toContainText(/Telegram|simulated|pending/i);
});

test("sample court order: explained with no keys, then its case", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "नमूना कोर्ट आदेश आज़माइए" }).click();
  await expect(page.getByText(/₹500/).first()).toBeVisible();
  await expect(page.getByText(/क्या यह आपका केस है/).first()).toBeVisible();
  await page.getByRole("button", { name: "हाँ, सही है" }).last().click();
  await expect(page.getByRole("article")).toContainText("पटना");
});

test("no network: the sample conversation is answered from today's saved answers", async ({ page, context }) => {
  await page.goto("/");
  await page.waitForResponse((r) => r.url().includes("/api/v1/offline-pack") && r.ok(), { timeout: 20_000 });
  await context.setOffline(true);
  await page.getByRole("button", { name: /Ram Prasad versus Shyam Lal/ }).click();
  await expect(page.getByText(/राम प्रसाद/).first()).toBeVisible();
  await expect(page.getByText("इंटरनेट नहीं है: यह आज का सहेजा हुआ जवाब है।")).toBeVisible();
  await page.getByRole("button", { name: "हाँ, सही है" }).first().click();
  await expect(page.getByRole("article")).toContainText("पटना");
  await context.setOffline(false);
});
