// The page mic: a command typed into it (as a transcript would arrive) goes
// through /api/v1/command and the page acts on it. Reading and moving happen
// at once; a change to a client's case is read back and waits for a yes.

import crypto from "node:crypto";
import { test, expect, signInAs } from "./fixtures";
import type { Page } from "@playwright/test";

async function command(page: Page, text: string) {
  const box = page.getByRole("textbox", { name: /type a command/i });
  if (!(await box.isVisible())) {
    // The panel opens on the mic; with no microphone in a test browser, it waits for typing.
    await page.getByRole("button", { name: /^speak a command$/i }).click();
  }
  const answered = page.waitForResponse((r) => r.url().endsWith("/api/v1/command") && r.request().method() === "POST");
  await box.fill(text);
  await box.press("Enter");
  return (await answered).json();
}

test("a person's case page: read the next date, then go to My cases", async ({ page }) => {
  await page.goto("/case/BRPT010012342023?lang=en");
  const said = await command(page, "when is my next date");
  expect(said).toMatchObject({ via: "rules", do: { id: "read_next" } });
  await expect(page.getByTestId("page-mic-reply")).toContainText(/next date is/i);

  const help = await command(page, "what can I say here");
  expect(help.chips.length).toBeGreaterThan(2);
  await expect(page.getByRole("button", { name: /next date/i }).first()).toBeVisible();

  await command(page, "open my cases");
  await expect(page).toHaveURL(/\/cases\?lang=en/);
});

test("a lawyer's note is read back and sent only after yes", async ({ page, request, browser }) => {
  const enrolment = `E2E/${crypto.randomInt(1e6)}/2021`;
  const added = await request.post("/api/v1/console/lawyers", { data: { name: "Adv. Voice Test", enrolment } });
  expect(added.ok()).toBe(true);
  const { invite } = await added.json();

  const lawyer = await browser.newPage();
  await lawyer.goto("/lawyer-join");
  await lawyer.getByLabel("Code").fill(invite.code);
  await lawyer.getByLabel(/new password/i).fill(crypto.randomBytes(9).toString("base64url"));
  await lawyer.getByRole("button", { name: /set password/i }).click();
  await expect(lawyer.getByText("Hearings in the next 7 days")).toBeVisible();

  // The client gives a code; the lawyer adds them.
  // The client signs in as Ram Prasad: the lawyer sees them by that name.
  await signInAs(page, "Ram Prasad");
  await page.goto("/case/BRPT010012342023?lang=en");
  await page.getByRole("tab", { name: /your lawyer/i }).click();
  await page.getByRole("button", { name: /give my lawyer a code/i }).click();
  const code = (await page.locator("p.tracking-\\[0\\.2em\\]").textContent())!.trim();
  await lawyer.goto("/lawyer/cases");
  await lawyer.getByLabel("Code from your client").fill(code);
  await lawyer.getByRole("button", { name: "Add client" }).click();
  await expect(lawyer.getByRole("link", { name: "Ram Prasad" })).toBeVisible();

  // Said: a note to the client. Read back, nothing sent yet.
  const asked = await command(lawyer, "Message Ram Prasad: bring the sale deed");
  expect(asked).toMatchObject({ confirm: true, do: { id: "message_client", text: "bring the sale deed" } });
  await expect(lawyer.getByTestId("page-mic-reply")).toContainText("Ram Prasad");
  await expect(lawyer.getByTestId("page-mic-reply")).toContainText("bring the sale deed");

  // A tapped yes sends it.
  const sent = lawyer.waitForResponse((r) => /\/api\/v1\/lawyer\/clients\/\d+$/.test(r.url()) && r.request().method() === "POST");
  await lawyer.getByRole("button", { name: /^yes$/i }).click();
  expect((await sent).ok()).toBe(true);
  await expect(lawyer.getByTestId("page-mic-reply")).toContainText("Sent to Ram Prasad");
});
