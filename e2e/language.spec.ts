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
  await expect(tries).toHaveCount(3);
  for (const l of await tries.evaluateAll((els) => els.map((e) => e.getAttribute("lang")))) expect(l).toBe("en");
});

test("?lang=en opens the home screen in English", async ({ page }) => {
  await page.goto("/?lang=en");
  await expect(page.getByText(EN_GREET)).toBeVisible();
  await expect(page.locator("form textarea")).toHaveAttribute("placeholder", /Ram Prasad vs Shyam Lal/);
});

test("a Hindi case page has no English left in the reminder form or footer", async ({ page }) => {
  // No bot in the browser tests: stand one in, so the Telegram card shows.
  await page.route("**/api/v1/link", (r) => r.fulfill({ json: { linked: false, bot: "TareekhTestBot" } }));
  await page.goto("/case/BRPT010012342023?lang=hi");
  await expect(page.getByRole("button", { name: "Telegram पर जारी रखें" })).toBeVisible();
  await expect(page.locator("footer")).toContainText("सामान्य सलाह देता है");
  await expect(page.locator("footer")).toContainText("क़ानूनी सेवा प्राधिकरण");
  await expect(page.getByText("Phone call")).toHaveCount(0);
});

test("My cases follows the chosen language, not the language a case was looked up in", async ({ page }) => {
  await page.goto("/cases");
  await page.evaluate(() => {
    localStorage.setItem("tareekh.lang", "en");
    localStorage.setItem(
      "tareekh.cases",
      JSON.stringify([{ cnr: "BRPT010012342023", title: "राम प्रसाद – श्याम लाल", court: "पटना सिविल कोर्ट", lang: "hi", sample: true, savedAt: new Date().toISOString() }]),
    );
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "My cases" })).toBeVisible();
  // Sample (demo) cases carry no "Sample data" tag.
  await expect(page.getByText("Sample data")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /राम प्रसाद/ })).toHaveAttribute("href", "/case/BRPT010012342023?lang=en");
});

test("the case page's sources tab is in the page's language", async ({ page }) => {
  await page.goto("/case/BRPT010012342023?lang=hi");
  await page.getByRole("tab", { name: /तारीख़ यह क्यों कह रहा है/ }).click();
  const panel = page.getByRole("tabpanel");
  await expect(panel).toContainText("अगली सुनवाई की तारीख़");
  await expect(panel).not.toContainText("Next hearing date");
  await expect(panel).not.toContainText("Every sentence Tareekh speaks");
});
