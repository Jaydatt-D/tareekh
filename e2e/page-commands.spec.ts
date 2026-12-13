// The page mic: a command typed into it (as a transcript would arrive) goes
// through /api/v1/command and the page acts on it. Reading and moving happen
// at once; a change to a client's case is read back and waits for a yes.

import crypto from "node:crypto";
import { test, expect, signInAs, addCaseByCnr } from "./fixtures";
import type { Page, Response } from "@playwright/test";
import { COMMAND_WORDS, PHRASES } from "../src/core/voice-commands/words";
import { WHY_WORDS } from "../src/core/i18n/why-words";

type L = keyof typeof COMMAND_WORDS;

async function command(page: Page, text: string, lang: L = "en") {
  const w = COMMAND_WORDS[lang];
  const box = page.getByRole("textbox", { name: w.typeHere });
  if (!(await box.isVisible())) {
    // The panel opens on the mic; with no microphone in a test browser, it waits for typing.
    await page.getByRole("button", { name: w.speak, exact: true }).click();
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

for (const lang of ["en", "hi", "ta"] as const) {
  test(`a case page in ${lang}: every tab, what it is about and why, by voice`, async ({ page }) => {
    await signInAs(page, "Ram Prasad");
    await addCaseByCnr(page, "BRPT010012342023", lang);
    await page.goto(`/case/BRPT010012342023?lang=${lang}`);
    for (const [id, tab] of [["open_file", "file"], ["open_rules", "rules"], ["open_sources", "sources"], ["open_timeline", "hearings"], ["open_lawyer", "lawyer"]] as const) {
      const said = await command(page, PHRASES[id][lang]![0], lang);
      expect(said, `${lang} ${id}`).toMatchObject({ do: { id } });
      await expect(page.locator(`[role="tab"][id$="-trigger-${tab}"]`)).toHaveAttribute("aria-selected", "true");
    }
    const about = await command(page, PHRASES.read_about[lang]![0], lang);
    expect(about).toMatchObject({ do: { id: "read_about" } });
    await expect(page.getByTestId("page-mic-reply")).toContainText({ en: "Ram Prasad brought this case against Shyam Lal", hi: "राम प्रसाद", ta: "ராம் பிரசாத்" }[lang]);
    const why = await command(page, PHRASES.read_why[lang]![0], lang);
    expect(why).toMatchObject({ do: { id: "read_why" } });
    await expect(page.getByTestId("page-mic-reply")).toContainText("15100");
    // No update from a lawyer is waiting: said so, nothing changes.
    const none = await command(page, PHRASES.accept_update[lang]![0], lang);
    expect(none.say).toBe(COMMAND_WORDS[lang].noUpdateWaiting);
  });
}

test("their own words, dictated: read back, saved only after yes, then read for 'why'", async ({ page }) => {
  await signInAs(page, "Ram Prasad");
  await addCaseByCnr(page, "BRPT010012342023", "hi");
  await page.goto("/case/BRPT010012342023?lang=hi");
  const story = "मेरे भाई ने बिना पूछे हमारी ज़मीन बेच दी";
  const asked = await command(page, `मेरे शब्दों में, ${story}`, "hi");
  expect(asked).toMatchObject({ confirm: true, do: { id: "write_story", text: story } });
  // Nothing saved yet.
  await expect(page.locator("#about-title").locator("xpath=../..")).not.toContainText(story);
  const saved = page.waitForResponse((r) => r.url().endsWith("/story") && r.request().method() === "PUT");
  await page.getByRole("button", { name: COMMAND_WORDS.hi.yes, exact: true }).click();
  expect((await saved).ok()).toBe(true);
  await expect(page.locator("#about-title").locator("xpath=../..")).toContainText(story);
  // Asked why: their own words come back.
  await command(page, "यह केस क्यों चल रहा है", "hi");
  await expect(page.getByTestId("page-mic-reply")).toContainText(story);
  // And kept: still there after a reload.
  await page.reload();
  await expect(page.locator("#about-title").locator("xpath=../..")).toContainText(story);
  expect(WHY_WORDS.hi.yourWords(story)).toContain(story);
});

test("a lawyer's updates, accepted and declined by voice after a read-back", async ({ page, request, browser }) => {
  const enrolment = `E2E/${crypto.randomInt(1e6)}/2022`;
  const added = await request.post("/api/v1/console/lawyers", { data: { name: "Adv. Voice Answer", enrolment } });
  expect(added.ok()).toBe(true);
  const { invite } = await added.json();
  const lawyer = await browser.newPage();
  await lawyer.goto("/lawyer-join");
  await lawyer.getByLabel("Code").fill(invite.code);
  await lawyer.getByLabel(/new password/i).fill(crypto.randomBytes(9).toString("base64url"));
  await lawyer.getByRole("button", { name: /set password/i }).click();
  await expect(lawyer.getByText("Hearings in the next 7 days")).toBeVisible();

  await signInAs(page, "Ram Prasad");
  await page.goto("/case/BRPT010012342023?lang=en");
  await page.getByRole("tab", { name: /your lawyer/i }).click();
  await page.getByRole("button", { name: /give my lawyer a code/i }).click();
  const code = (await page.locator("p.tracking-\\[0\\.2em\\]").textContent())!.trim();
  await lawyer.goto("/lawyer/cases");
  await lawyer.getByLabel("Code from your client").fill(code);
  await lawyer.getByRole("button", { name: "Add client" }).click();
  await expect(lawyer.getByRole("link", { name: "Ram Prasad" })).toBeVisible();

  // The lawyer proposes a next date, by voice.
  const propose = async (when: string) => {
    await command(lawyer, `next date for Ram Prasad is ${when}`);
    const sent = lawyer.waitForResponse((r) => /\/api\/v1\/lawyer\/clients\/\d+$/.test(r.url()) && r.request().method() === "POST");
    await lawyer.getByRole("button", { name: /^yes$/i }).click();
    expect((await sent).ok()).toBe(true);
  };
  await propose("20 January");

  // The client accepts it by voice: read back first, done after yes.
  await page.reload();
  const asked = await command(page, "accept my lawyer's update");
  expect(asked).toMatchObject({ confirm: true, do: { id: "accept_update" } });
  await expect(page.getByTestId("page-mic-reply")).toContainText("Adv. Voice Answer");
  const answered = page.waitForResponse((r) => r.url().includes("/lawyer") && r.request().method() === "POST");
  await page.getByRole("button", { name: /^yes$/i }).click();
  expect((await answered).ok()).toBe(true);
  await page.getByRole("tab", { name: /your lawyer/i }).click();
  await expect(page.getByText("Added to your case").first()).toBeVisible();

  // A second one, declined.
  await propose("27 January");
  await page.reload();
  await command(page, "decline my lawyer's update");
  const declined = page.waitForResponse((r) => r.url().includes("/lawyer") && r.request().method() === "POST");
  await page.getByRole("button", { name: /^yes$/i }).click();
  expect((await declined).ok()).toBe(true);
  await page.getByRole("tab", { name: /your lawyer/i }).click();
  await expect(page.getByText(/declined/i).first()).toBeVisible();
});

test("a lawyer, by voice: several cases updated at once, documents asked for, and another reminder", async ({ request, browser }) => {
  const enrolment = `E2E/${crypto.randomInt(1e6)}/2023`;
  const added = await request.post("/api/v1/console/lawyers", { data: { name: "Adv. Many Voices", enrolment } });
  expect(added.ok()).toBe(true);
  const { invite } = await added.json();
  const lawyer = await browser.newPage();
  await lawyer.goto("/lawyer-join");
  await lawyer.getByLabel("Code").fill(invite.code);
  await lawyer.getByLabel(/new password/i).fill(crypto.randomBytes(9).toString("base64url"));
  await lawyer.getByRole("button", { name: /set password/i }).click();
  await expect(lawyer.getByText("Hearings in the next 7 days")).toBeVisible();

  // Two clients, each in their own browser, each giving the lawyer a code.
  const clients: Record<string, Page> = {};
  for (const [name, cnr] of [["Ram Prasad", "BRPT010012342023"], ["Meena Devi", "TSHY010045212022"]] as const) {
    const client = await (await browser.newContext()).newPage();
    await signInAs(client, name);
    await addCaseByCnr(client, cnr);
    await client.goto(`/case/${cnr}?lang=en`);
    await client.getByRole("tab", { name: /your lawyer/i }).click();
    await client.getByRole("button", { name: /give my lawyer a code/i }).click();
    const code = (await client.locator("p.tracking-\\[0\\.2em\\]").textContent())!.trim();
    await lawyer.goto("/lawyer/cases");
    await lawyer.getByLabel("Code from your client").fill(code);
    await lawyer.getByRole("button", { name: "Add client" }).click();
    await expect(lawyer.getByRole("link", { name })).toBeVisible();
    clients[cnr] = client;
  }
  await lawyer.goto("/lawyer");
  // A tapped yes: the change goes to each client named, every one accepted.
  const yes = async (posts: number) => {
    const statuses: number[] = [];
    const seen = (r: Response) => {
      if (/\/api\/v1\/lawyer\/clients\/\d+$/.test(r.url()) && r.request().method() === "POST") statuses.push(r.status());
    };
    lawyer.on("response", seen);
    await lawyer.getByRole("button", { name: /^yes$/i }).click();
    await expect.poll(() => statuses.length).toBe(posts);
    lawyer.off("response", seen);
    expect(statuses.every((s) => s === 200)).toBe(true);
  };

  // "Take the following cases and update them": which, then what, then read back with both names.
  const first = await command(lawyer, "take the following cases and update them");
  expect(first.say).toMatch(/^Which clients\?/);
  const second = await command(lawyer, "Ram Prasad and Meena Devi");
  expect(second.say).toMatch(/^What is the update\?/);
  const third = await command(lawyer, "next date 20 January, arguments");
  expect(third).toMatchObject({ confirm: true, do: { id: "update_cases", stage: "arguments" } });
  expect(third.do.targets).toHaveLength(2);
  await expect(lawyer.getByTestId("page-mic-reply")).toContainText("Ram Prasad and Meena Devi");
  await yes(2);
  await expect(lawyer.getByTestId("page-mic-reply")).toContainText("Sent to Ram Prasad and Meena Devi to approve");

  // A list of documents, asked for in one breath.
  const docs = await command(lawyer, "Ask Meena Devi to submit the following documents: the sale deed, the mutation copy and two years of tax receipts");
  expect(docs).toMatchObject({ confirm: true, do: { id: "message_client", text: "Please submit the following documents: the sale deed, the mutation copy and two years of tax receipts" } });
  await yes(1);

  // "Send them another reminder": Meena, just spoken about.
  const again = await command(lawyer, "send them another reminder for this case");
  expect(again).toMatchObject({ confirm: true, do: { id: "remind_client" } });
  await expect(lawyer.getByTestId("page-mic-reply")).toContainText("Meena Devi");
  await yes(1);
  await expect(lawyer.getByTestId("page-mic-reply")).toContainText("Reminder sent to Meena Devi");

  // In Hindi: read back in Hindi, and a "no" sends nothing.
  const hindi = await command(lawyer, "सभी क्लाइंट को संदेश भेजो कि सोमवार को कोर्ट बंद है");
  expect(hindi).toMatchObject({ lang: "hi", confirm: true, do: { id: "message_client" } });
  expect(hindi.do.targets).toHaveLength(2);
  await expect(lawyer.getByTestId("page-mic-reply")).toContainText("संदेश भेजें");
  await lawyer.getByRole("button", { name: COMMAND_WORDS.hi.no, exact: true }).click();
  await expect(lawyer.getByTestId("page-mic-reply")).toContainText(COMMAND_WORDS.hi.cancelled);

  // What the clients see: the update waiting for each, the note and the reminder for Meena.
  for (const cnr of ["BRPT010012342023", "TSHY010045212022"]) {
    const view = await (await clients[cnr].request.get(`/api/v1/cases/${cnr}/lawyer`)).json();
    expect(JSON.stringify(view), cnr).toContain("arguments");
  }
  const meena = JSON.stringify(await (await clients.TSHY010045212022.request.get("/api/v1/cases/TSHY010045212022/lawyer")).json());
  expect(meena).toContain("Please submit the following documents: the sale deed, the mutation copy and two years of tax receipts");
  expect(meena).toContain("A reminder from your lawyer about your case.");
});
