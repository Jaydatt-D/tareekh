// The lawyer console: a lawyer signs in with the code the operator gave, a
// client gives their lawyer a code from the case page, the lawyer sends an
// update, and it reaches the case only when the client accepts it.

import crypto from "node:crypto";
import { test, expect, signInAs } from "./fixtures";

test("a client chooses a lawyer, the lawyer sends an update, the client accepts it", async ({ page, request, browser }) => {
  // The operator adds a lawyer (the local console has no password) and gets a code.
  const enrolment = `E2E/${crypto.randomInt(1e6)}/2020`;
  const added = await request.post("/api/v1/console/lawyers", { data: { name: "Adv. Test Lawyer", enrolment } });
  expect(added.ok()).toBe(true);
  const { invite } = await added.json();

  // The lawyer sets a password and lands on the overview.
  const lawyer = await browser.newPage();
  await lawyer.goto("/lawyer-join");
  await lawyer.getByLabel("Code").fill(invite.code);
  await lawyer.getByLabel(/new password/i).fill(crypto.randomBytes(9).toString("base64url"));
  await lawyer.getByRole("button", { name: /set password/i }).click();
  await expect(lawyer.getByRole("heading", { name: /good (morning|afternoon|evening)/i })).toBeVisible();
  await expect(lawyer.getByText("Hearings in the next 7 days")).toBeVisible();

  // The client opens their case and gets a code for their lawyer.
  // The client signs in as Ram Prasad: the lawyer sees them by that name.
  await signInAs(page, "Ram Prasad");
  // A sample case with no lawyer yet (the starting data gives BRPT… one).
  await page.goto("/case/TSHY010045212022?lang=en");
  await page.getByRole("tab", { name: /your lawyer/i }).click();
  await expect(page.getByText("No lawyer follows this case yet.")).toBeVisible();
  await page.getByRole("button", { name: /give my lawyer a code/i }).click();
  const code = (await page.locator("p.tracking-\\[0\\.2em\\]").textContent())!.trim();
  expect(code).toMatch(/^\d{6}$/);

  // The lawyer adds the client and sends an update.
  await lawyer.goto("/lawyer/cases");
  await lawyer.getByLabel("Code from your client").fill(code);
  await lawyer.getByRole("button", { name: "Add client" }).click();
  await lawyer.getByRole("link", { name: "Ram Prasad" }).click();
  await lawyer.getByLabel("Note for your client").fill("Written statement filed today.");
  await lawyer.getByRole("button", { name: "Send for approval" }).click();
  await expect(lawyer.getByText("Waiting for client")).toBeVisible();

  // The client sees it arrive without a reload, accepts it, and it is on their case.
  await expect(page.getByText("Adv. Test Lawyer").first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("“Written statement filed today.”")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Accept" }).click();
  // It stays on the lawyer tab as added, not gone.
  await expect(page.getByText("Added to your case").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept" })).toHaveCount(0);
  // On the case's main page, under Your lawyer.
  await page.getByRole("tab", { name: /case file/i }).click();
  await expect(page.getByText("“Written statement filed today.”").filter({ visible: true }).first()).toBeVisible();
  // In the timeline, marked as from the lawyer.
  await page.getByRole("tab", { name: /timeline/i }).click();
  await expect(page.getByText("From your lawyer").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("tab", { name: /update my case/i }).click();
  await expect(page.getByText("“Written statement filed today.”")).toBeVisible();

  // The lawyer sees it accepted, without a reload.
  await expect(lawyer.getByText("Your update, accepted").first()).toBeVisible({ timeout: 15_000 });

  // The lawyer sends a note, a reminder, and the same reminder again: each one reaches the client.
  await page.getByRole("tab", { name: /your lawyer/i }).click();
  await lawyer.getByRole("radio", { name: "note" }).click();
  await lawyer.getByLabel("Message").fill("Bring your Aadhaar card.");
  await lawyer.getByRole("button", { name: "Save note" }).click();
  await expect(lawyer.getByText("Note saved").first()).toBeVisible();
  await expect(page.getByText("Bring your Aadhaar card.").filter({ visible: true })).toHaveCount(1, { timeout: 15_000 });
  await lawyer.getByRole("radio", { name: "reminder" }).click();
  await lawyer.getByLabel("Message").fill("Hearing tomorrow at 10.");
  await lawyer.getByRole("button", { name: "Save reminder" }).click();
  await expect(page.getByText("Hearing tomorrow at 10.").filter({ visible: true })).toHaveCount(1, { timeout: 15_000 });
  await expect(lawyer.getByRole("button", { name: "Save reminder" })).toBeEnabled({ timeout: 5_000 });
  await lawyer.getByRole("button", { name: "Save reminder" }).click();
  await expect(page.getByText("Hearing tomorrow at 10.").filter({ visible: true })).toHaveCount(2, { timeout: 15_000 });
  await lawyer.close();
});
