// Linking a browser to a Telegram chat: one conversation, one case file.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ after: (fn: () => unknown) => void Promise.resolve().then(fn) }));
import { reloadConfig } from "@/platform/config";
import { store, useMemoryDbForTests } from "@/platform/db";
import { caseFile } from "@/platform/repositories/case-file";
import { linkCodes, links } from "@/platform/repositories/links";
import { outbox, subscriptions } from "@/platform/repositories/outbox";
import { people } from "@/platform/repositories/people";
import { sessions } from "@/platform/repositories/sessions";
import { linkService } from "@/services/link-service";
import { cleanup } from "@/services/cleanup";
import { runTurn } from "@/services/turn-service";
import { phrases } from "@/core/i18n/phrases";

const saved = { ...process.env };
const WEB = "web-session-0001";
const TG = "tg-42";
const CASE = "Ram Prasad vs Shyam Lal Patna";

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
});
afterEach(() => {
  process.env = { ...saved };
  reloadConfig();
});

const web = (text: string | undefined, extra: Record<string, unknown> = {}) =>
  runTurn({ sessionId: WEB, channel: "web", text, source: "typed", lang: "en", ...extra });
const tg = (text: string | undefined, extra: Record<string, unknown> = {}) =>
  runTurn({ sessionId: TG, channel: "telegram", text, source: "telegram", lang: "en", phone: "tg:42", ...extra });

describe("links and codes", () => {
  it("an unlinked session is its own conversation (no behaviour change)", async () => {
    expect(await links.conversationFor(WEB)).toBe(WEB);
    expect(await links.sessionsOf(WEB)).toEqual([WEB]);
    const r = await web(CASE);
    expect(r.kind).toBe("confirm");
    expect((await sessions.get(WEB))?.stage).toBe("confirm");
  });

  it("a token works once and not after 10 minutes", async () => {
    const { code, expiresAt } = await linkCodes.create("token", WEB, "BRPT010012342023");
    expect(code).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(new Date(expiresAt).getTime() - Date.now()).toBeGreaterThan(9 * 60_000);
    expect(await linkCodes.consume(code, "token")).toEqual({ ownerId: WEB, cnr: "BRPT010012342023" });
    expect(await linkCodes.consume(code, "token")).toBeNull();

    const late = await linkCodes.create("digits", WEB);
    expect(late.code).toMatch(/^\d{6}$/);
    expect(await linkCodes.digitsLive()).toBe(true);
    expect(await linkCodes.consume(late.code, "token")).toBeNull(); // wrong kind
    await (await store()).run("UPDATE link_codes SET expires_at = ?", new Date(Date.now() - 1000).toISOString());
    expect(await linkCodes.consume(late.code, "digits")).toBeNull();
    expect(await linkCodes.digitsLive()).toBe(false);
  });

  it("only a hash of the code is stored", async () => {
    const { code } = await linkCodes.create("token", WEB);
    const rows = await (await store()).all<{ code_hash: string }>("SELECT code_hash FROM link_codes");
    expect(rows[0].code_hash).not.toContain(code);
  });
});

describe("joining", () => {
  it("joining moves the case file and the web conversation, keeping the Telegram contact", async () => {
    await tg("hello");
    await web(CASE);
    await web("yes");
    expect((await caseFile.list(WEB)).map((c) => c.cnr)).toEqual(["BRPT010012342023"]);
    await people.setPrefersVoice(WEB, true);

    await linkService.join(WEB, TG);

    expect(await links.conversationFor(WEB)).toBe(TG);
    expect(await caseFile.list(WEB)).toEqual([]);
    expect((await caseFile.list(TG))[0]).toMatchObject({ cnr: "BRPT010012342023", title: expect.stringContaining("Ram Prasad") });
    const conv = await sessions.get(TG);
    expect(conv).toMatchObject({ id: TG, channel: "telegram", phone: "tg:42", lastCnr: "BRPT010012342023" });
    expect(await people.prefersVoice(TG)).toBe(true);
    expect((await links.sessionsOf(TG)).sort()).toEqual([TG, WEB].sort());
  });

  it("the newer side's conversation wins", async () => {
    await web(CASE); // web is waiting for "is this your case?"
    await (await store()).run("UPDATE sessions SET updated_at = ? WHERE id = ?", new Date(Date.now() - 60_000).toISOString(), WEB);
    await tg("hello"); // Telegram used since
    await linkService.join(WEB, TG);
    expect((await sessions.get(TG))?.stage).not.toBe("confirm");
  });

  it("after linking, a web 'yes' to a case can finish a confirmation started in Telegram", async () => {
    await tg(CASE);
    expect((await sessions.get(TG))?.stage).toBe("confirm");
    await linkService.join(WEB, TG);
    const r = await web(undefined, { action: "yes" });
    expect(r.kind).toBe("answer");
    expect(r.card?.cnr).toBe("BRPT010012342023");
  });

  it("a linked web answer offers a Telegram reminder and sets it on yes; Telegram still sets it automatically", async () => {
    await tg("hello");
    await linkService.join(WEB, TG);
    await web(CASE);
    const answer = await web("yes");
    expect(answer.kind).toBe("answer");
    expect(answer.text).toContain(phrases("en").remindOfferTelegram);
    expect(await subscriptions.all()).toHaveLength(0);
    const set = await web("yes");
    expect(set.kind).toBe("reminder_set");
    expect((await subscriptions.all())[0]).toMatchObject({ contact: "tg:42", channel: "telegram" });

    // In Telegram itself, an answer still sets the reminder without asking.
    await (await store()).run("DELETE FROM subscriptions");
    await (await store()).run("DELETE FROM outbox");
    await tg(CASE);
    const inChat = await tg("yes");
    expect(inChat.text).not.toContain(phrases("en").remindOfferTelegram);
    expect(await subscriptions.all()).toHaveLength(1);
    expect((await outbox.list({})).length).toBeGreaterThan(0);
  });
});

describe("what survives", () => {
  it("cleanup deleting the Telegram session row keeps the link and case file; the next web turn reaches the same conversation", async () => {
    await tg(CASE);
    await tg("yes");
    await linkService.join(WEB, TG);
    const later = new Date(Date.now() + 25 * 3_600_000);
    await cleanup(later);
    expect(await sessions.get(TG)).toBeUndefined();
    expect(await links.conversationFor(WEB)).toBe(TG);
    expect(await caseFile.list(TG)).toHaveLength(1);
    await web("hello");
    expect(await sessions.get(TG)).toMatchObject({ phone: "tg:42" });
    expect(await sessions.get(WEB)).toBeUndefined();
  });

  it("after unlinkWeb the browser starts a fresh conversation and can't see the Telegram case file", async () => {
    await tg(CASE);
    await tg("yes");
    await linkService.join(WEB, TG);
    await linkService.unlinkWeb(WEB);
    expect(await links.conversationFor(WEB)).toBe(WEB);
    expect(await caseFile.list(WEB)).toEqual([]);
    const r = await web("yes");
    expect(r.kind).not.toBe("answer");
    expect((await sessions.get(WEB))?.phone).toBeUndefined();
  });

  it("unlinkTelegram undoes every browser linked to the chat", async () => {
    await linkService.join(WEB, TG);
    await linkService.join("web-session-0002", TG);
    await linkService.unlinkTelegram(TG);
    expect(await links.sessionsOf(TG)).toEqual([TG]);
  });

  it("the case page's Remind me on Telegram uses the linked chat, and needs a link", async () => {
    const { POST } = await import("@/app/api/v1/cases/[cnr]/subscribe/route");
    const ask = (sessionId: string) =>
      POST(new Request("http://x/api/v1/cases/BRPT010012342023/subscribe", { method: "POST", body: JSON.stringify({ sessionId, channel: "telegram", lang: "en" }) }), {
        params: Promise.resolve({ cnr: "BRPT010012342023" }),
      });
    expect((await ask(WEB)).status).toBe(400); // not linked yet
    await tg("hello");
    await linkService.join(WEB, TG);
    const res = await ask(WEB);
    expect(res.status).toBe(200);
    expect((await subscriptions.all())[0]).toMatchObject({ contact: "tg:42", channel: "telegram" });
  });

  it("Listen still works for a linked browser's reply", async () => {
    const { POST } = await import("@/app/api/v1/speak/route");
    await linkService.join(WEB, TG);
    await web(CASE, { requestId: "req-linked-listen" });
    const res = await POST(new Request("http://x/api/v1/speak", { method: "POST", body: JSON.stringify({ sessionId: WEB, requestId: "req-linked-listen" }) }), {});
    expect(res.status).toBe(200);
  });

});

describe("a browser can't pose as another channel", () => {
  it("a web turn with a Telegram, WhatsApp or call session id is refused", async () => {
    await tg(CASE);
    for (const id of ["tg-42", "wa-919800000001", "call-919800000001", "TG-42"]) {
      await expect(runTurn({ sessionId: id, channel: "web", text: "yes", source: "typed" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    }
    expect((await sessions.get(TG))?.stage).toBe("confirm");
  });

  it("the web routes refuse those ids too", async () => {
    const { POST: speak } = await import("@/app/api/v1/speak/route");
    const res = await speak(new Request("http://x/api/v1/speak", { method: "POST", body: JSON.stringify({ sessionId: "tg-42", requestId: "req-anything-1" }) }), {});
    expect(res.status).toBe(400);
    const { POST: turn } = await import("@/app/api/v1/turn/route");
    const form = new FormData();
    form.set("sessionId", "tg-4200000");
    form.set("text", "yes");
    expect((await turn(new Request("http://x/api/v1/turn", { method: "POST", body: form }), {})).status).toBe(400);
  });
});

