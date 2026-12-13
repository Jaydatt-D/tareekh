import { addCaseByCnr, expect, signInAs, test } from "./fixtures";

const CNR = "BRPT010012342023";

test("the case page says what the case is about, what to do now, and keeps their own words", async ({ page }) => {
  await signInAs(page, "Ram Prasad");
  await addCaseByCnr(page, CNR);
  await page.addInitScript(() => localStorage.setItem("tareekh.lang", "en"));
  await page.goto(`/case/${CNR}?lang=en`);
  const about = page.getByRole("region", { name: "What this case is about" });
  await expect(about).toContainText("brought this case against");
  await expect(about).toContainText("civil case");
  const advice = page.getByRole("region", { name: "What you can do now" });
  await expect(advice).toContainText("lawyer");
  await expect(advice.getByRole("link", { name: "Ask about this case" })).toHaveAttribute("href", `/?case=${CNR}&lang=en`);
  await about.getByRole("button", { name: "Write what happened" }).click();
  await about.getByRole("textbox").fill("My neighbour built a wall on my land in 2022.");
  await about.getByRole("button", { name: "Save" }).click();
  await expect(about.getByRole("status")).toHaveText("Saved");
  await page.screenshot({ path: "test-results/case-about.png", fullPage: true });
  await page.reload();
  await expect(page.getByRole("region", { name: "What this case is about" })).toContainText("My neighbour built a wall on my land in 2022.");
});
