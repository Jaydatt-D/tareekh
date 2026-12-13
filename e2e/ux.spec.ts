// The smaller helpers: what to do next at the top of the case page, the first
// visit's three steps, larger text, a case page readable offline, and for the
// lawyer a to-do list, picking several clients at once, ready-made notes and
// undoing a change made by voice.

import crypto from "node:crypto";
import type { Page } from "@playwright/test";
import { test, expect, signInAs, addCaseByCnr } from "./fixtures";
import { COMMAND_WORDS } from "../src/core/voice-commands/words";
import { VOLUNTEER_WORDS } from "../src/core/i18n/volunteer-words";
import { ui } from "../src/core/i18n/ui";

const CNR = "BRPT010012342023";

async function command(page: Page, text: string) {
  const w = COMMAND_WORDS.en;
  const box = page.getByRole("textbox", { name: w.typeHere });
  if (!(await box.isVisible())) await page.getByRole("button", { name: w.speak, exact: true }).click();
  const answered = page.waitForResponse((r) => r.url().endsWith("/api/v1/command") && r.request().method() === "POST");
  await box.fill(text);
  await box.press("Enter");
  return (await answered).json();
}

test("the case page starts with what to do next, and its button opens the reminder", async ({ page }) => {
  await addCaseByCnr(page, CNR);
  await page.goto(`/case/${CNR}?lang=en`);
  const next = page.getByRole("region", { name: "What you can do now" });
  await expect(next).toBeVisible();
  await expect(next).toContainText("Next date");
  // Above the tabs: seen before anything else.
  const tabs = page.getByRole("tablist").first();
  expect((await next.boundingBox())!.y).toBeLessThan((await tabs.boundingBox())!.y);
  await next.getByRole("button", { name: "Remind me" }).click();
  await expect(page.locator("#remind")).toBeVisible();
});

test("the first visit shows three steps once, and larger text stays on", async ({ page }) => {
  await page.goto("/?lang=en");
  const intro = page.getByRole("region", { name: "Tareekh in three steps" });
  await expect(intro).toBeVisible();
  await expect(intro.getByRole("listitem")).toHaveCount(3);
  await intro.getByRole("button", { name: "Got it" }).last().click();
  await expect(intro).toBeHidden();
  await page.reload();
  await expect(page.getByRole("button", { name: "Try a sample court order" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Tareekh in three steps" })).toBeHidden();

  // Larger text, from the sidebar: kept after a reload.
  await page.getByRole("button", { name: "Larger text" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-text", "large");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-text", "large");
  await page.getByRole("button", { name: "Larger text" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-text", "large");
});

test("a case page opened before can be read with no network", async ({ page, context }) => {
  await addCaseByCnr(page, CNR);
  await page.goto(`/case/${CNR}?lang=en`);
  // The offline helper takes over this page, then keeps the next load of it.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect.poll(() => page.evaluate(async () => (await (await caches.open("tareekh-pages-v1")).keys()).length)).toBeGreaterThan(0);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ram Prasad");
  await expect(page.getByRole("status").filter({ hasText: "You're offline" })).toBeVisible();
  await context.setOffline(false);
});

test("a lawyer: a to-do list, several clients picked at once, a ready-made note, and undo by voice", async ({ request, browser }) => {
  const added = await request.post("/api/v1/console/lawyers", { data: { name: "Adv. Many Hands", enrolment: `E2E/${crypto.randomInt(1e6)}/2024` } });
  expect(added.ok()).toBe(true);
  const { invite } = await added.json();
  const lawyer = await browser.newPage();
  await lawyer.goto("/lawyer-join");
  await lawyer.getByLabel("Code").fill(invite.code);
  await lawyer.getByLabel(/new password/i).fill(crypto.randomBytes(9).toString("base64url"));
  await lawyer.getByRole("button", { name: /set password/i }).click();
  await expect(lawyer.getByRole("region", { name: "To do" })).toBeVisible();

  // One client, who gives the lawyer a code.
  const client = await (await browser.newContext()).newPage();
  await signInAs(client, "Ram Prasad");
  await addCaseByCnr(client, CNR);
  await client.goto(`/case/${CNR}?lang=en`);
  await client.getByRole("tab", { name: /your lawyer/i }).click();
  await client.getByRole("button", { name: /give my lawyer a code/i }).click();
  const code = (await client.locator("p.tracking-\\[0\\.2em\\]").textContent())!.trim();
  // Closed: an open case page marks a note seen at once, and a seen note can't be taken back.
  await client.context().close();
  await lawyer.goto("/lawyer/cases");
  await lawyer.getByLabel("Code from your client").fill(code);
  await lawyer.getByRole("button", { name: "Add client" }).click();
  await expect(lawyer.getByRole("link", { name: "Ram Prasad" })).toBeVisible();

  // Picked from the list: a ready-made note, sent, then taken back.
  await lawyer.getByRole("checkbox", { name: "Pick every client shown" }).check();
  await lawyer.getByRole("button", { name: "Send a note" }).click();
  await lawyer.getByRole("button", { name: "Call me" }).click();
  await lawyer.getByRole("button", { name: "Send to 1" }).click();
  await expect(lawyer.getByText("Note sent to 1 client.")).toBeVisible();
  await lawyer.getByRole("button", { name: "Undo" }).click();
  await expect(lawyer.getByText("Taken back. Your clients won't see it.")).toBeVisible();

  // On the client's page, a ready-made note comes in the client's language.
  await lawyer.getByRole("link", { name: "Ram Prasad" }).click();
  await lawyer.getByRole("button", { name: "No need to come" }).click();
  await expect(lawyer.locator("#text")).toHaveValue(/court/);

  // By voice: a note, read back, sent after yes, then undone.
  const said = await command(lawyer, "message Ram Prasad: please bring the sale deed");
  expect(said).toMatchObject({ confirm: true, do: { id: "message_client" } });
  await lawyer.getByRole("button", { name: /^yes$/i }).click();
  await expect(lawyer.getByTestId("page-mic-reply")).toContainText("Ram Prasad");
  await lawyer.getByRole("button", { name: "Undo" }).click();
  await expect(lawyer.getByTestId("page-mic-reply")).toHaveText("Undone.");
  // Gone from the case timeline (the mic panel still shows what was said).
  await expect(lawyer.getByRole("region", { name: "Case timeline" })).not.toContainText("please bring the sale deed");
});

test("asking for a lawyer in the chat reaches the volunteer queue, and the volunteer sees how to reach them", async ({ page, request, browser }) => {
  const phone = `9${String(crypto.randomInt(1e8, 1e9))}`;
  await page.goto("/?lang=en");
  const box = page.getByRole("textbox", { name: ui("en").typeInstead });
  const ask = async (text: string, kind: string) => {
    const answered = page.waitForResponse((r) => r.url().endsWith("/api/v1/turn") && r.request().method() === "POST");
    await box.fill(text);
    await box.press("Enter");
    expect((await (await answered).json()).kind).toBe(kind);
  };
  const said = `I want to file a case against my landlord ${phone.slice(-4)}, I need a lawyer`;
  await ask(said, "lawyer_offer");
  await expect(page.getByText(VOLUNTEER_WORDS.en.offer)).toBeVisible();
  await ask("yes", "lawyer_phone");
  await ask(phone, "lawyer_queued");
  await expect(page.getByText(VOLUNTEER_WORDS.en.queued)).toBeVisible();

  const added = await request.post("/api/v1/console/lawyers", { data: { name: "Adv. Volunteer", enrolment: `E2E/${crypto.randomInt(1e6)}/2025` } });
  const { invite } = await added.json();
  const lawyer = await browser.newPage();
  await lawyer.goto("/lawyer-join");
  await lawyer.getByLabel("Code").fill(invite.code);
  await lawyer.getByLabel(/new password/i).fill(crypto.randomBytes(9).toString("base64url"));
  await lawyer.getByRole("button", { name: /set password/i }).click();
  await expect(lawyer.getByRole("region", { name: "To do" })).toBeVisible();
  await lawyer.goto("/lawyer/volunteer?kind=legal_aid");
  const item = lawyer.getByRole("listitem").filter({ hasText: said });
  await expect(item).toContainText("Free legal help");
  await expect(item).not.toContainText(phone);
  await item.getByRole("button", { name: "Take this case" }).click();
  await expect(item.getByRole("link", { name: new RegExp(phone) })).toBeVisible();
});

test("a photo sent in the chat shows as the picture itself", async ({ page }) => {
  await page.goto("/?lang=en");
  // A 2x2 white PNG.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP8//8/AxJgYmAAAOz1Av8qYRb9AAAAAElFTkSuQmCC", "base64");
  const answered = page.waitForResponse((r) => r.url().endsWith("/api/v1/turn") && r.request().method() === "POST");
  await page.locator('input[type="file"][accept="image/*"]').first().setInputFiles({ name: "order.png", mimeType: "image/png", buffer: png });
  await answered;
  // The reply may come in another language (a photo says nothing about it): the picture is found by its source.
  const photo = page.locator('figure img[src^="blob:"]');
  await expect(photo).toBeVisible();
  expect((await photo.getAttribute("alt"))?.length).toBeGreaterThan(3);
  await expect(page.getByText(/^📷/)).toHaveCount(0);
});

test("a lawyer can send a reminder again the same day, as often as needed", async ({ request, browser }) => {
  const added = await request.post("/api/v1/console/lawyers", { data: { name: "Adv. Twice", enrolment: `E2E/${crypto.randomInt(1e6)}/2023` } });
  const { invite } = await added.json();
  const lawyer = await browser.newPage();
  await lawyer.goto("/lawyer-join");
  await lawyer.getByLabel("Code").fill(invite.code);
  await lawyer.getByLabel(/new password/i).fill(crypto.randomBytes(9).toString("base64url"));
  await lawyer.getByRole("button", { name: /set password/i }).click();
  await expect(lawyer.getByRole("region", { name: "To do" })).toBeVisible();
  const client = await (await browser.newContext()).newPage();
  await signInAs(client, "Ram Prasad");
  await addCaseByCnr(client, "BRPT010012342023");
  await client.goto(`/case/BRPT010012342023?lang=en`);
  await client.getByRole("tab", { name: /your lawyer/i }).click();
  await client.getByRole("button", { name: /give my lawyer a code/i }).click();
  const code = (await client.locator("p.tracking-\\[0\\.2em\\]").textContent())!.trim();
  await client.context().close();
  await lawyer.goto("/lawyer/cases");
  await lawyer.getByLabel("Code from your client").fill(code);
  await lawyer.getByRole("button", { name: "Add client" }).click();
  await lawyer.getByRole("link", { name: "Ram Prasad" }).click();
  // From the client's page: the same reminder, three times.
  const box = lawyer.locator("#reminder");
  await box.locator("textarea").fill("Bring your Aadhaar card.");
  for (let i = 0; i < 3; i++) {
    const sent = lawyer.waitForResponse((r) => /\/api\/v1\/lawyer\/clients\/\d+$/.test(r.url()) && r.request().method() === "POST");
    await box.getByRole("button", { name: /Save reminder|Saved/ }).click();
    expect((await sent).ok()).toBe(true);
  }
  // Emptied: still pressable, and it says what is missing.
  await box.locator("textarea").fill("");
  await box.getByRole("button", { name: "Save reminder" }).click();
  await expect(box.getByRole("alert")).toHaveText("Write the message first.");
  // The reminders page: two lists, pending and sent.
  await lawyer.goto("/lawyer/reminders");
  await expect(lawyer.getByRole("heading", { name: /^Pending/ })).toBeVisible();
  await expect(lawyer.getByRole("heading", { name: /^Sent/ })).toBeVisible();
  await expect(lawyer.getByRole("region", { name: /^Sent/ })).toContainText("Bring your Aadhaar card.");
  await lawyer.goBack();
  // An update waiting for the client: "Remind" pressed again straight away.
  const linkId = /\/lawyer\/cases\/(\d+)/.exec(lawyer.url())![1];
  const proposed = await lawyer.request.post(`/api/v1/lawyer/clients/${linkId}`, { data: { action: "propose", happenedOn: new Date().toISOString().slice(0, 10), stage: "arguments" } });
  expect(proposed.ok()).toBe(true);
  await lawyer.goto("/lawyer/requests?status=pending");
  const remind = lawyer.getByRole("button", { name: /^(Remind|Reminded) Ram Prasad$/ }).first();
  for (let i = 0; i < 2; i++) {
    const sent = lawyer.waitForResponse((r) => /\/api\/v1\/lawyer\/clients\/\d+$/.test(r.url()) && r.request().method() === "POST");
    await expect(remind).toBeEnabled();
    await remind.click();
    expect((await sent).ok()).toBe(true);
  }
  await expect(remind).toBeEnabled();
});
