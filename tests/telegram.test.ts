// The Telegram bot: webhook secret, a full conversation with tap buttons,
// automatic reminders to the same chat, and delivery from the outbox.
// The Bot API is faked: every call is recorded instead of sent.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pending: Promise<unknown>[] = [];
vi.mock("next/server", () => ({ after: (fn: () => unknown) => void pending.push(Promise.resolve().then(fn)) }));

import { reloadConfig, config } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { deliveryChannelFor, outbox, subscriptions } from "@/platform/repositories/outbox";
import { turns } from "@/platform/repositories/turns";
import { sessions } from "@/platform/repositories/sessions";
import { phrases } from "@/core/i18n/phrases";
import { POST as webhook } from "@/app/api/telegram/route";
import { speech } from "@/adapters";
import { outboxService } from "@/services/outbox-service";

type Call = { method: string; body: Record<string, unknown> };
let calls: Call[] = [];
let nextUpdate = 1000;

function fakeTelegram() {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL, init?: RequestInit) => {
      const method = String(url).split("/").pop()!;
      const body = init?.body instanceof FormData ? Object.fromEntries(init.body.entries()) : JSON.parse(String(init?.body ?? "{}"));
      calls.push({ method, body });
      const result = method === "getFile" ? { file_path: "voice/file_1.oga", file_size: 3 } : { message_id: calls.length };
      return new Response(JSON.stringify({ ok: true, result }), { headers: { "Content-Type": "application/json" } });
    }),
  );
}

async function send(update: Record<string, unknown>, secret = config.telegram.webhookSecret) {
  const res = await webhook(
    new Request("http://x/api/telegram", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(secret ? { "x-telegram-bot-api-secret-token": secret } : {}) },
      body: JSON.stringify({ update_id: nextUpdate++, ...update }),
    }),
  );
  await Promise.all(pending.splice(0));
  return res;
}

const text = (t: string, chatId = 42) => ({ message: { message_id: 1, chat: { id: chatId, type: "private" }, from: { id: chatId, language_code: "en" }, text: t } });
const tap = (data: string, chatId = 42) => ({ callback_query: { id: "cb1", from: { id: chatId }, data, message: { chat: { id: chatId } } } });
const sent = () => calls.filter((c) => c.method === "sendMessage");

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  process.env.TELEGRAM_BOT_TOKEN = "123456:test-token";
  reloadConfig();
  await useMemoryDbForTests();
  fakeTelegram();
});
afterEach(() => vi.unstubAllGlobals());

describe("Telegram webhook", () => {
  it("is off without a bot token", async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    reloadConfig();
    expect((await send(text("hi"), "x")).status).toBe(404);
  });

  it("refuses calls without the secret", async () => {
    expect((await send(text("hi"), "wrong")).status).toBe(403);
    expect(calls).toEqual([]);
  });

  it("asks to confirm the case with tap buttons, and yes answers and sets the reminder", async () => {
    expect((await send(text("Ram Prasad vs Shyam Lal Patna"))).status).toBe(200);
    const [ask] = sent();
    expect(ask.body.chat_id).toBe("42");
    const buttons = (ask.body.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard.flat();
    expect(buttons.map((b) => b.callback_data)).toEqual(["yes", "no"]);
    expect((await turns.list({ limit: 1 }))[0].channel).toBe("telegram");

    await send(tap("yes"));
    expect(calls.some((c) => c.method === "answerCallbackQuery")).toBe(true);
    const answer = sent().at(-1)!;
    expect(String(answer.body.text)).toContain("📅");
    // The chat is known, so the reminder is set without asking for a number.
    expect(String(answer.body.text)).not.toContain(phrases("en").remindOffer);
    const subs = await subscriptions.all();
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({ contact: "tg:42", channel: "telegram" });
  });

  it("starts over on /start and answers each update only once", async () => {
    await send({ update_id: 7, ...text("/start") });
    await send({ update_id: 7, ...text("/start") });
    expect(sent()).toHaveLength(1);
  });

  it("ignores group chats", async () => {
    await send({ message: { message_id: 1, chat: { id: -5, type: "group" }, from: { id: 9 }, text: "hi" } });
    expect(sent()).toEqual([]);
  });
});

describe("Telegram languages", () => {
  const buttonData = (c: Call) => (c.body.reply_markup as { inline_keyboard: { callback_data: string }[][] } | undefined)?.inline_keyboard.flat().map((b) => b.callback_data) ?? [];

  it("greets on /start with all ten languages to pick from", async () => {
    await send(text("/start"));
    expect(buttonData(sent()[0])).toEqual(["l:hi", "l:en", "l:bn", "l:ta", "l:mr", "l:te", "l:gu", "l:kn", "l:ml", "l:pa"]);
  });

  it("/language shows the picker without starting a conversation", async () => {
    await send(text("/language"));
    expect(sent()).toHaveLength(1);
    expect(buttonData(sent()[0])).toHaveLength(10);
    expect(await turns.list({ limit: 1 })).toEqual([]);
  });

  it("a tapped language is kept, and the bot greets in it", async () => {
    await send(tap("l:ta"));
    const s = await sessions.get("tg-42");
    expect(s).toMatchObject({ lang: "ta", langPinned: true });
    expect(String(sent()[0].body.text)).toMatch(/[\u0B80-\u0BFF]/); // Tamil script
    // Typing in English afterwards does not switch away.
    await send(text("Ram Prasad vs Shyam Lal Patna"));
    expect((await sessions.get("tg-42"))?.lang).toBe("ta");
  });

  it("the phone's language is only a first guess: writing in Hindi switches", async () => {
    await send(text("राम प्रसाद बनाम श्याम लाल पटना")); // from an English-language phone
    const s = await sessions.get("tg-42");
    expect(s?.lang).toBe("hi");
    expect(s?.langPinned).toBeFalsy();
  });
});

describe("Telegram voice notes", () => {
  afterEach(() => vi.restoreAllMocks());

  it("downloads the voice note, understands it, and answers", async () => {
    const heard = vi.spyOn(speech, "transcribe").mockResolvedValue({ value: { text: "राम प्रसाद बनाम श्याम लाल पटना", lang: "hi" }, provider: "sarvam" } as never);
    await send({ message: { message_id: 2, chat: { id: 42, type: "private" }, from: { id: 42 }, voice: { file_id: "v1", mime_type: "audio/ogg" } } });
    expect(calls.some((c) => c.method === "getFile")).toBe(true);
    expect(heard.mock.calls[0][0]).toMatchObject({ mimeType: "audio/ogg" });
    const [ask] = sent();
    expect(String(ask.body.text)).toContain("राम प्रसाद");
    expect((await turns.list({ limit: 1 }))[0].channel).toBe("telegram");
  });

  it("a spoken language request switches the chat's language", async () => {
    vi.spyOn(speech, "transcribe").mockResolvedValue({ value: { text: "Marathi mein bolo", lang: "hi" }, provider: "sarvam" } as never);
    await send({ message: { message_id: 3, chat: { id: 42, type: "private" }, from: { id: 42 }, voice: { file_id: "v2" } } });
    expect(await sessions.get("tg-42")).toMatchObject({ lang: "mr", langPinned: true });
  });
});

describe("Telegram reminders", () => {
  it("are delivered to the chat from the outbox", async () => {
    await send(text("Ram Prasad vs Shyam Lal Patna"));
    await send(tap("yes"));
    calls = [];
    const [item] = await outbox.list({ status: "pending" });
    expect(item.channel).toBe("telegram");
    const done = await outboxService.sendNow(item.id);
    expect(done?.status).toBe("sent");
    expect(sent()[0].body.chat_id).toBe("42");
  });

  it("send a family member's phone number to WhatsApp, not Telegram", () => {
    expect(deliveryChannelFor("telegram", "tg:42")).toBe("telegram");
    expect(deliveryChannelFor("telegram", "+919876543210")).toBe("whatsapp");
    expect(deliveryChannelFor("voice", "+919876543210")).toBe("call");
  });
});
