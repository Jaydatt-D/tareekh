// Signing in with an ID and a name, and each account seeing only its own cases.

import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

const uniqueId = (tag: string) => `${tag}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function signOut(page: Page) {
  await page.request.delete("/api/v1/account");
}

async function signInOnScreen(page: Page, id: string, name: string) {
  await page.getByLabel("Your ID").fill(id);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Continue" }).click();
}

test("the app asks who you are first; a new ID is made only after asking", async ({ page }) => {
  await signOut(page);
  await page.goto("/?lang=en");
  await expect(page.getByRole("heading", { name: "Sign in to Tareekh" })).toBeVisible();
  const id = uniqueId("asha");
  await signInOnScreen(page, id, "Asha Devi");
  await expect(page.getByText(`No account has the ID “${id}”`)).toBeVisible();
  await page.getByRole("button", { name: "Yes, make my account" }).click();
  // Signed in: the app itself, with the account named in the sidebar.
  await expect(page.getByRole("heading", { name: "Sign in to Tareekh" })).toHaveCount(0);
  await expect(page.getByRole("complementary").getByText("Asha Devi")).toBeVisible();
  await expect(page.getByRole("complementary").getByText(id)).toBeVisible();

  // The same ID with a different name is refused.
  await signOut(page);
  await page.goto("/cases?lang=en");
  await signInOnScreen(page, id, "Someone Else");
  await expect(page.getByText("This ID belongs to another name")).toBeVisible();
  // The right name, in any capitals, signs in.
  await page.getByLabel("Your name").fill("asha devi");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Sign in to Tareekh")).toHaveCount(0);
});

test("two people on one browser see only their own cases", async ({ page }) => {
  const added = await page.request.post("/api/v1/cases/mine", { data: { case: { petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi", nextDate: "2027-01-20" } } });
  expect(added.ok()).toBe(true);
  // English chosen, as a person who picked it has: the app follows the chosen language.
  await page.addInitScript(() => localStorage.setItem("tareekh.lang", "en"));
  await page.goto("/cases?lang=en");
  await expect(page.getByRole("link", { name: "Zoya Fernandes vs Iqbal Qureshi", exact: true })).toBeVisible();

  // Sign out from the sidebar; the next person signs in on the same browser.
  await page.getByRole("complementary").getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in to Tareekh" })).toBeVisible();
  await page.goto("/cases?lang=en");
  const other = uniqueId("ravi");
  await signInOnScreen(page, other, "Ravi");
  await page.getByRole("button", { name: "Yes, make my account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Zoya Fernandes vs Iqbal Qureshi")).toHaveCount(0);
  // Not by asking the server either.
  const list = (await (await page.request.get("/api/v1/cases/mine")).json()) as { cases: { title: string }[] };
  expect(list.cases.map((c) => c.title)).not.toContain("Zoya Fernandes vs Iqbal Qureshi");
});

test("a case page asks who you are before showing anyone's updates", async ({ page }) => {
  await signOut(page);
  await page.goto("/case/BRPT010012342023?lang=en");
  await expect(page.getByRole("heading", { name: "Sign in to Tareekh" })).toBeVisible();
});
