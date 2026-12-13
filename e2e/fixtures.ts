import { test as base, expect, type Page } from "@playwright/test";

/** Headless Chromium has no voices: make every spoken reply "finish" at once. And a signed-in account. */
export const test = base.extend({
  page: async ({ page }, provide) => {
    await page.addInitScript(() => {
      const synth = window.speechSynthesis;
      if (synth) {
        synth.speak = (u: SpeechSynthesisUtterance) => {
          setTimeout(() => u.onend?.(new Event("end") as SpeechSynthesisEvent), 20);
        };
      }
    });
    // Every test is its own person: a new account, signed in before the page
    // opens (page.request shares the page's cookies). A test about the sign-in
    // screen itself signs out first.
    const id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const res = await page.request.post("/api/v1/account", { data: { id, name: "Test Person", create: true } });
    expect(res.ok(), `sign in as ${id}: ${res.status()}`).toBe(true);
    await provide(page);
  },
});

/** Sign this page in as a new account with the given name (instead of "Test Person"). */
export async function signInAs(page: Page, name: string): Promise<void> {
  const id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const res = await page.request.post("/api/v1/account", { data: { id, name, create: true } });
  expect(res.ok(), `sign in as ${name}: ${res.status()}`).toBe(true);
}

/** Add a court case to the signed-in account, as asking about it in the chat does. */
export async function addCaseByCnr(page: Page, cnr: string, lang = "en"): Promise<void> {
  const turns: Record<string, string>[] = [{ text: cnr, lang, source: "typed" }, { action: "yes", lang }];
  for (const fields of turns) {
    const res = await page.request.post("/api/v1/turn", { multipart: fields });
    expect(res.ok(), `turn for ${cnr}: ${res.status()}`).toBe(true);
  }
}

export { expect };
