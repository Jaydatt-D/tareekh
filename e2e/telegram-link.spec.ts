// Continue on Telegram from the app: the one-tap link with a QR, the
// 6-digit code, the linked state, the app link the bot sends, and replies
// that speak only when Listen is tapped. The bot isn't configured in the
// browser tests, so the /api/v1/link calls are answered here.

import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

const CASE = "/case/BRPT010012342023?lang=en";
const BOT = "TareekhTestBot";

async function linkApi(page: Page, state: { linked: boolean; made?: number }) {
  await page.route("**/api/v1/link", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { linked: state.linked, bot: BOT } });
    if (r.request().method() === "DELETE") {
      state.linked = false;
      return r.fulfill({ json: { linked: false } });
    }
    state.made = (state.made ?? 0) + 1;
    return r.fulfill({ json: { token: "tok", digits: "123456", bot: BOT, botUrl: `https://t.me/${BOT}?start=tok`, expiresAt: new Date(Date.now() + 600_000).toISOString() } });
  });
}

test("case page shows Continue on Telegram with a 6-digit code", async ({ page }) => {
  const state = { linked: false, made: 0 };
  await linkApi(page, state);
  await page.goto(CASE);
  // No code exists until the person asks: a screenshot of the page carries none.
  await expect(page.getByRole("button", { name: "Continue on Telegram" })).toBeVisible();
  await expect(page.getByText("123456")).toBeHidden();
  expect(state.made).toBe(0);
  await page.getByRole("button", { name: "Continue on Telegram" }).click();
  const go = page.getByRole("link", { name: "Continue on Telegram" });
  await expect(go).toHaveAttribute("href", `https://t.me/${BOT}?start=tok`);
  await expect(go).toHaveAttribute("target", "_blank");
  await expect(page.getByText(`Or send this code to @${BOT}:`)).toBeVisible();
  await expect(page.getByText("123456")).toBeVisible();
  await expect(page.getByTestId("tg-qr")).toBeVisible(); // desktop width
});

test("linked state shows Disconnect and it unlinks", async ({ page }) => {
  const state = { linked: true };
  await linkApi(page, state);
  await page.goto(CASE);
  await expect(page.getByText("Linked to Telegram ✓")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remind me on Telegram" })).toBeVisible();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("button", { name: "Continue on Telegram" })).toBeVisible();
  expect(state.linked).toBe(false);
});

test("?link= asks first, then claims, and the address bar is cleaned", async ({ page }) => {
  let claimed = 0;
  await page.route("**/api/v1/link/claim", (r) => {
    claimed++;
    return r.fulfill({ json: { linked: true } });
  });
  await page.route("**/api/v1/link", (r) => r.fulfill({ json: { linked: claimed > 0, bot: BOT } }));
  await page.route("**/api/v1/history", (r) =>
    r.fulfill({ json: { messages: [{ at: new Date().toISOString(), channel: "telegram", who: "you", text: "Ram Prasad vs Shyam Lal Patna" }] } }),
  );
  await page.goto("/?link=abcdefghijklmnopqrstuvwxyz012345");
  await expect(page).toHaveURL(/\/$/);
  expect(claimed).toBe(0); // nothing happens without a yes
  await page.getByRole("button", { name: /^(Yes, link|हाँ, जोड़ें)$/ }).click();
  await expect.poll(() => claimed).toBe(1);
  // What was said on Telegram is not laid over this chat: it is its own chat, "Telegram", opened from Chats.
  await expect(page.getByText("Ram Prasad vs Shyam Lal Patna")).toHaveCount(0);
  await page.getByRole("button", { name: /^(Chats|पुरानी बातचीत)$/ }).first().click();
  await page.getByRole("dialog").getByText("Telegram", { exact: true }).click();
  await expect(page.locator("[data-message]").getByText("Ram Prasad vs Shyam Lal Patna")).toBeVisible();
});

test("a typed message shows a Listen button and plays nothing by itself", async ({ page }) => {
  let speakCalls = 0;
  await page.route("**/api/v1/speak", (r) => {
    speakCalls++;
    return r.fulfill({ json: { url: null } });
  });
  await page.addInitScript(() => {
    (window as unknown as { __spoken: number }).__spoken = 0;
    const synth = window.speechSynthesis;
    const orig = synth?.speak.bind(synth);
    // Only words count: the silent, zero-volume utterance a tap uses to unlock
    // speech on iPhones is not the app speaking.
    if (synth && orig) synth.speak = (u) => (u.text.trim() && (window as unknown as { __spoken: number }).__spoken++, orig(u));
  });
  await page.goto("/");
  // Let the greeting finish before typing.
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => (window as unknown as { __spoken: number }).__spoken);
  await page.getByRole("textbox", { name: "लिखकर पूछें" }).fill("Ram Prasad vs Shyam Lal Patna");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/राम प्रसाद|Ram Prasad/).last()).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __spoken: number }).__spoken)).toBe(before);
  expect(speakCalls).toBe(0);
  await expect(page.getByRole("button", { name: /^(Listen|सुनिए)$/ }).last()).toBeVisible();
});

test("after the chat says yes, the app shows who is asking and links only on its own yes", async ({ page }) => {
  let pending = false;
  let answered: boolean | undefined;
  await page.route("**/api/v1/link/confirm", async (r) => {
    answered = (r.request().postDataJSON() as { yes: boolean }).yes;
    pending = false;
    return r.fulfill({ json: { linked: answered } });
  });
  await page.route("**/api/v1/link", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { linked: false, bot: BOT, ...(pending ? { pending: { name: "@asha_k" } } : {}) } });
    return r.fulfill({ json: { token: "tok", digits: "123456", bot: BOT, botUrl: `https://t.me/${BOT}?start=tok`, expiresAt: new Date(Date.now() + 600_000).toISOString() } });
  });
  await page.goto(CASE);
  await page.getByRole("button", { name: "Continue on Telegram" }).click();
  await expect(page.getByText("123456")).toBeVisible();
  pending = true; // the chat tapped Yes
  await expect(page.getByText("Telegram @asha_k wants to link to this app. Say yes only if this is your Telegram.")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("123456")).toBeHidden(); // the code is used up
  await page.getByRole("button", { name: "Yes, link" }).click();
  await expect(page.getByText("Linked to Telegram ✓")).toBeVisible();
  expect(answered).toBe(true);
});

test("No in the app doesn't link and goes back to the button", async ({ page }) => {
  let answered: boolean | undefined;
  await page.route("**/api/v1/link/confirm", async (r) => {
    answered = (r.request().postDataJSON() as { yes: boolean }).yes;
    return r.fulfill({ json: { linked: false } });
  });
  await page.route("**/api/v1/link", (r) => r.fulfill({ json: { linked: false, bot: BOT, ...(answered === undefined ? { pending: { name: "Mallory" } } : {}) } }));
  await page.goto(CASE); // a reload while a chat waits still asks
  await expect(page.getByText(/Telegram Mallory wants to link/)).toBeVisible();
  await page.getByRole("button", { name: "No", exact: true }).click();
  await expect(page.getByRole("button", { name: "Continue on Telegram" })).toBeVisible();
  expect(answered).toBe(false);
});
