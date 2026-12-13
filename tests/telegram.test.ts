// The Telegram bot: webhook secret, a full conversation with tap buttons,
// automatic reminders to the same chat, and delivery from the outbox.
// The Bot API is faked: every call is recorded instead of sent.

import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

const pending: Promise<unknown>[] = [];
vi.mock("next/server", () => ({ after: (fn: () => unknown) => void pending.push(Promise.resolve().then(fn)) }));

import { reloadConfig, config } from "@/platform/config";
import { todayIst } from "@/core/speech/format";
import { useMemoryDbForTests } from "@/platform/db";
import { deliveryChannelFor, outbox, subscriptions } from "@/platform/repositories/outbox";
import { turns } from "@/platform/repositories/turns";
import { sessions } from "@/platform/repositories/sessions";
import { phrases } from "@/core/i18n/phrases";
import { POST as webhook } from "@/app/api/telegram/route";
import { audioIdFor, llm, speech } from "@/adapters";
import { audioStore } from "@/platform/repositories/audio";
import { people } from "@/platform/repositories/people";
import { outboxService } from "@/services/outbox-service";
import { cnrFromSpeech, withoutClockTimes } from "@/core/cnr/cnr";
import { nowIso, store } from "@/platform/db";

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
let nextTap = 1;
const tap = (data: string, chatId = 42, messageId?: number, who: { first_name?: string; username?: string } = {}) => ({
  callback_query: { id: `cb${nextTap++}`, from: { id: chatId, language_code: "en", ...who }, data, message: { ...(messageId === undefined ? {} : { message_id: messageId }), chat: { id: chatId } } },
});
/** The Telegram chat an account is linked to, if any. */
const chatOf = async (userId: string) => (await import("@/platform/repositories/links")).telegramLinks.chatOf(userId);
/** Yes in the app (the signed-in account), after Yes in the chat. */
async function confirmInApp(account: string): Promise<boolean> {
  const { finishLinkInApp } = await import("@/services/telegram-service");
  const done = await finishLinkInApp(account);
  await Promise.all(pending.splice(0));
  return done;
}
const sent = () => calls.filter((c) => c.method === "sendMessage");

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  process.env.TELEGRAM_BOT_TOKEN = "123456:test-token";
  reloadConfig();
  await useMemoryDbForTests();
  // Every test talks as chat 42: start each with fresh rate limits.
  (globalThis as { __tareekhBuckets?: Map<string, unknown> }).__tareekhBuckets?.clear();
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
    const answer = sent().find((c) => String(c.body.text).includes("📅"))!;
    expect(answer).toBeDefined();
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

  it("the same message reaching two servers is answered once", async () => {
    const { forgetSeenUpdates } = await import("@/services/telegram-service");
    await send({ update_id: 8, ...text("/start") });
    forgetSeenUpdates(); // a second server has its own memory
    await send({ update_id: 8, ...text("/start") });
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

describe("Telegram voice replies: only when spoken to", () => {
  let made: string[] = [];
  beforeEach(() => {
    made = [];
    vi.spyOn(speech, "serverTtsAvailable").mockReturnValue(true);
    vi.spyOn(speech, "synthesize").mockImplementation(async (words, lang) => {
      made.push(words);
      const id = audioIdFor(words, lang);
      await audioStore.put(id, Buffer.from([1, 2]), "audio/mpeg", null);
      return { id, url: `/api/audio/${id}`, provider: "sarvam", cached: false, ms: 5 };
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.TELEGRAM_VOICE_REPLIES;
    reloadConfig();
  });
  const voiceNotes = () => calls.filter((c) => c.method === "sendVoice" || c.method === "sendAudio");

  it("typed text gets a text reply and no voice note", async () => {
    await send(text("Ram Prasad vs Shyam Lal Patna"));
    expect(sent()).toHaveLength(1);
    expect(voiceNotes()).toHaveLength(0);
    expect(made).toEqual([]);
  });

  it("a voice note gets a voice note back", async () => {
    vi.spyOn(speech, "transcribe").mockResolvedValue({ value: { text: "Ram Prasad vs Shyam Lal Patna", lang: "en" }, provider: "sarvam" } as never);
    await send({ message: { message_id: 4, chat: { id: 42, type: "private" }, from: { id: 42 }, voice: { file_id: "v3", mime_type: "audio/ogg" } } });
    expect(voiceNotes()).toHaveLength(1);
    expect(made).toHaveLength(1);
  });

  it("TELEGRAM_VOICE_REPLIES=never sends no voice even to a voice note", async () => {
    process.env.TELEGRAM_VOICE_REPLIES = "never";
    reloadConfig();
    vi.spyOn(speech, "transcribe").mockResolvedValue({ value: { text: "Ram Prasad vs Shyam Lal Patna", lang: "en" }, provider: "sarvam" } as never);
    await send({ message: { message_id: 5, chat: { id: 42, type: "private" }, from: { id: 42 }, voice: { file_id: "v4" } } });
    expect(voiceNotes()).toHaveLength(0);
    expect(made).toEqual([]);
  });

  it("a reminder is spoken only to someone whose last message was a voice note", async () => {
    await send(text("Ram Prasad vs Shyam Lal Patna"));
    await send(tap("yes"));
    const [item] = await outbox.list({ status: "pending" });
    calls = [];
    made = [];
    await outboxService.sendNow(item.id);
    expect(voiceNotes()).toHaveLength(0);
    expect(made).toEqual([]);

    await people.setPrefersVoice("tg-42", true);
    await (await store()).run("UPDATE outbox SET status = 'pending' WHERE id = ?", item.id);
    calls = [];
    await outboxService.sendNow(item.id);
    expect(voiceNotes()).toHaveLength(1);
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

describe("Telegram fixes from the first real chat", () => {
  it("answers a button once: a double tap is ignored and the buttons go away", async () => {
    await send(text("Ram Prasad vs Shyam Lal Patna"));
    const before = sent().length;
    await send(tap("yes", 42, 5));
    await send(tap("yes", 42, 5));
    const answers = sent().slice(before).filter((c) => String(c.body.text).includes("📅"));
    expect(answers).toHaveLength(1);
    expect(calls.filter((c) => c.method === "answerCallbackQuery")).toHaveLength(2);
    expect(calls.some((c) => c.method === "editMessageReplyMarkup" && c.body.message_id === 5)).toBe(true);
    expect((await turns.list({ limit: 50 })).filter((t) => t.inputKind === "action")).toHaveLength(1);
  });

  it("a tap on another message still works", async () => {
    await send(text("Ram Prasad vs Shyam Lal Patna"));
    await send(tap("yes", 42, 5));
    await send(text("Ram Prasad vs Shyam Lal Patna"));
    const before = sent().length;
    await send(tap("yes", 42, 9));
    expect(sent().slice(before).some((c) => String(c.body.text).includes("📅"))).toBe(true);
  });

  it("ignores a clock time copied along with the message", async () => {
    await send(text("Ram Prasad vs Shyam Lal Patna10:05 PM"));
    const [ask] = sent();
    expect(String(ask.body.text)).toContain("Ram Prasad");
    expect((await sessions.get("tg-42"))?.stage).toBe("confirm");
  });

  it("sends a reminder that is already due right after the reply", async () => {
    // Noon in India today: the sample hearing is two days off, so its
    // reminder (8 am today) is due. Without a fixed hour this only passed
    // between 8 am and midnight IST. (Today, not a fixed date: the sample
    // cases are dated from the real day.)
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${todayIst()}T12:00:00+05:30`) });
    onTestFinished(() => void vi.useRealTimers());
    await send(text("Ram Prasad vs Shyam Lal Patna"));
    await send(tap("yes", 42, 5));
    const items = await outbox.list({ cnr: "BRPT010012342023" });
    const due = items.filter((i) => i.scheduledFor <= nowIso());
    expect(due.length).toBeGreaterThan(0);
    expect(due.every((i) => i.status === "sent")).toBe(true);
    // The answer comes first, then the reminder.
    const texts = sent().map((c) => String(c.body.text));
    expect(texts.findIndex((t) => t.includes("📅"))).toBeLessThan(texts.length - 1);
  });
});

describe("clock times", () => {
  it("are removed from typed text", () => {
    expect(withoutClockTimes("Ram Prasad vs Shyam Lal Patna10:05 PM")).toBe("Ram Prasad vs Shyam Lal Patna");
    expect(withoutClockTimes("Sita Devi 9.30 am")).toBe("Sita Devi");
    expect(withoutClockTimes("hearing at 14:30")).toBe("hearing at");
  });

  it("leave CNR numbers and other numbers alone", () => {
    expect(withoutClockTimes("BRPT010012342023")).toBe("BRPT010012342023");
    expect(withoutClockTimes("case 1234/2023")).toBe("case 1234/2023");
    expect(cnrFromSpeech("BRPT010012342023 10:05 PM").cnr).toBe("BRPT010012342023");
    expect(cnrFromSpeech("Patna10:05 PM").cnr).toBeUndefined();
  });
});

describe("linking from the bot", () => {
  const buttonData = (call: Call) => (call.body.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard.flat().map((b) => b.callback_data);

  it("/start with the app's link asks first; Yes in both places joins the account and answers the case", async () => {
    const { linkCodes, links } = await import("@/platform/repositories/links");
    const { code } = await linkCodes.create("token", "u:browser-0042", "BRPT010012342023");
    await send(text(`/start ${code}`));
    const ask = sent()[0];
    expect(String(ask.body.text)).toBe(phrases("en").linkConfirm);
    // A link someone forwarded does nothing until the person taps Yes.
    expect(await chatOf("browser-0042")).toBeUndefined();
    const [yes] = buttonData(ask);
    calls = [];
    await send(tap(yes, 42, 901));
    // The chat's Yes isn't enough: the app has to say yes too.
    expect(await chatOf("browser-0042")).toBeUndefined();
    expect(String(sent()[0].body.text)).toBe(phrases("en").linkFinishInApp);
    calls = [];
    expect(await confirmInApp("u:browser-0042")).toBe(true);
    expect(await links.conversationFor("tg-42")).toBe("u:browser-0042");
    expect(await chatOf("browser-0042")).toBe("42");
    const texts = sent().map((c) => String(c.body.text));
    expect(texts[0]).toBe(phrases("en").linked);
    expect(texts.some((t) => t.includes("📅"))).toBe(true);
  });

  it("the browser sees who is asking, and No there leaves it unlinked and tells the chat", async () => {
    const { linkCodes } = await import("@/platform/repositories/links");
    const { code } = await linkCodes.create("token", "u:browser-0050");
    await send(text(`/start ${code}`, 51));
    const [yes] = buttonData(sent()[0]);
    await send(tap(yes, 51, 910, { first_name: "Mallory https://evil.example/x", username: "mal_lory" }));
    expect((await linkCodes.offerFor("u:browser-0050"))?.name).toBe("@mal_lory");
    calls = [];
    const { declineLinkInApp } = await import("@/services/telegram-service");
    await declineLinkInApp("u:browser-0050");
    expect(await chatOf("browser-0050")).toBeUndefined();
    expect(await linkCodes.offerFor("u:browser-0050")).toBeNull();
    expect(sent().map((c) => [c.body.chat_id, String(c.body.text)])).toEqual([["51", phrases("en").linkDeclined]]);
    expect(await confirmInApp("u:browser-0050")).toBe(false); // nothing left to confirm
  });

  it("a name without a username is shown plain, with links taken out", async () => {
    const { linkCodes } = await import("@/platform/repositories/links");
    const { code } = await linkCodes.create("token", "u:browser-0052");
    await send(text(`/start ${code}`, 53));
    await send(tap(buttonData(sent()[0])[0], 53, 911, { first_name: "Mallory https://evil.example/x" }));
    expect((await linkCodes.offerFor("u:browser-0052"))?.name).toBe("Mallory (no username)");
  });

  it("a first name can't pass itself off as a username", async () => {
    const { linkCodes } = await import("@/platform/repositories/links");
    const { code } = await linkCodes.create("token", "u:browser-0058");
    await send(text(`/start ${code}`, 59));
    await send(tap(buttonData(sent()[0])[0], 59, 914, { first_name: "@asha_k" }));
    expect((await linkCodes.offerFor("u:browser-0058"))?.name).toBe("asha_k (no username)");
  });

  it("a second chat can't replace the one the browser is being asked about", async () => {
    const { linkCodes } = await import("@/platform/repositories/links");
    const a = await linkCodes.create("token", "u:browser-0054");
    const b = await linkCodes.create("digits", "u:browser-0054");
    await send(text(`/start ${a.code}`, 55));
    await send(tap(buttonData(sent()[0])[0], 55, 912));
    calls = [];
    await send(text(b.code, 56));
    await send(tap(buttonData(sent()[0])[0], 56, 913));
    expect(String(sent().at(-1)?.body.text)).toBe(phrases("en").codeBad);
    expect((await linkCodes.offerFor("u:browser-0054"))?.conversationId).toBe("tg-55");
  });

  it("No leaves the chat unlinked, and a used link gets 'that code didn't work'", async () => {
    const { linkCodes } = await import("@/platform/repositories/links");
    const { code } = await linkCodes.create("token", "u:browser-0042");
    await send(text(`/start ${code}`));
    const [, no] = buttonData(sent()[0]);
    await send(tap(no, 42, 902));
    expect(await chatOf("browser-0042")).toBeUndefined();
    calls = [];
    await send(text(`/start ${code}`));
    expect(String(sent()[0].body.text)).toBe(phrases("en").codeBad);
  });

  it("digit guesses are limited across all chats, not just one", async () => {
    const { linkCodes } = await import("@/platform/repositories/links");
    const { code } = await linkCodes.create("digits", "u:browser-0045");
    const wrong = code === "000000" ? "111111" : "000000";
    for (let chat = 1000; chat < 1031; chat++) await send(text(wrong, chat));
    // A new server, with empty memory, still knows: the count is in the database.
    (globalThis as { __tareekhBuckets?: Map<string, unknown> }).__tareekhBuckets?.clear();
    await send(text(code, 2000)); // right code, but 31 wrong guesses were just made
    expect(await chatOf("browser-0045")).toBeUndefined();
  });

  it("six digits link when a code is waiting, and are tried at most 5 times in 10 minutes", async () => {
    const { linkCodes, links } = await import("@/platform/repositories/links");
    const { code } = await linkCodes.create("digits", "u:browser-0043");
    for (let i = 0; i < 5; i++) await send(text(code === "000000" ? "111111" : "000000", 77));
    calls = [];
    await send(text(code, 77)); // the right code, but too many tries
    expect(await chatOf("browser-0043")).toBeUndefined();
    calls = [];
    await send(text(`/link ${code}`));
    const [yes] = buttonData(sent()[0]); // asked first
    await send(tap(yes, 42, 904));
    await confirmInApp("u:browser-0043");
    expect(await links.conversationFor("tg-42")).toBe("u:browser-0043");
    expect(await chatOf("browser-0043")).toBe("42");
  });

  it("six digits that match no code go on as an ordinary message even while someone's code is waiting; /link 000000 still says the code didn't work", async () => {
    const { linkCodes } = await import("@/platform/repositories/links");
    const { code } = await linkCodes.create("digits", "u:browser-0046");
    const other = code === "123456" ? "654321" : "123456";
    await send(text(other));
    expect(String(sent()[0].body.text)).not.toBe(phrases("en").codeBad);
    expect((await turns.list({ limit: 5 })).length).toBe(1);
    calls = [];
    await send(text(`/link ${other}`));
    expect(String(sent()[0].body.text)).toBe(phrases("en").codeBad);
  });

  it("six digits that match a code ask Yes/No in the chat before linking", async () => {
    const { linkCodes, links } = await import("@/platform/repositories/links");
    const { code } = await linkCodes.create("digits", "u:browser-0047");
    await send(text(code, 48));
    expect(await chatOf("browser-0047")).toBeUndefined(); // not yet
    expect(String(sent()[0].body.text)).toBe(phrases("en").linkConfirm);
    const [yes] = buttonData(sent()[0]);
    await send(tap(yes, 48, 903));
    expect(await chatOf("browser-0047")).toBeUndefined(); // the browser hasn't said yes
    await confirmInApp("u:browser-0047");
    expect(await links.conversationFor("tg-48")).toBe("u:browser-0047");
    expect(await chatOf("browser-0047")).toBe("48");
  });

  it("a code typed with a space or a dash, as people copy it, still matches", async () => {
    const { linkCodes } = await import("@/platform/repositories/links");
    for (const [chat, web, sep] of [[60, "u:browser-0060", " "], [61, "u:browser-0061", "-"]] as const) {
      const { code } = await linkCodes.create("digits", web);
      calls = [];
      await send(text(`${code.slice(0, 3)}${sep}${code.slice(3)}`, chat));
      expect(String(sent()[0].body.text)).toBe(phrases("en").linkConfirm);
    }
    calls = [];
    const { code } = await linkCodes.create("digits", "u:browser-0062");
    await send(text(`/link ${code.slice(0, 3)} ${code.slice(3)}`, 62));
    expect(String(sent()[0].body.text)).toBe(phrases("en").linkConfirm);
  });

  it("six digits with no code waiting are an ordinary message", async () => {
    await send(text("123456"));
    expect(String(sent()[0].body.text)).not.toBe(phrases("en").codeBad);
    expect((await turns.list({ limit: 5 })).length).toBe(1);
  });

  it("/link gives a web link that opens the app linked, and /unlink undoes every link", async () => {
    const { linkCodes, links } = await import("@/platform/repositories/links");
    const { linkService } = await import("@/services/link-service");
    await send(text("Ram Prasad vs Shyam Lal Patna"));
    await send(tap("yes"));
    calls = [];
    await send(text("/link"));
    const msg = String(sent()[0].body.text);
    const token = /\?link=([A-Za-z0-9_-]+)/.exec(msg)?.[1];
    expect(token).toBeTruthy();
    expect(await linkCodes.consume(token!, "token")).toEqual({ ownerId: "tg-42", cnr: "BRPT010012342023" });

    await linkService.join("u:browser-0044", "tg-42");
    calls = [];
    await send(text("/unlink"));
    expect(String(sent()[0].body.text)).toBe(phrases("en").unlinked);
    expect(await chatOf("browser-0044")).toBeUndefined();
    expect(await links.conversationFor("tg-42")).toBe("tg-42");
  });
});


describe("Telegram photos", () => {
  const ORDER = "Time allowed for W.S. subject to cost of Rs. 500/- to be paid to the plaintiff.";
  const photoMsg = (caption?: string, chatId = 42) => ({
    message: { message_id: 1, chat: { id: chatId, type: "private" }, from: { id: chatId, language_code: "en" }, photo: [{ file_id: "small", width: 90, height: 90 }, { file_id: "big", width: 1280, height: 960 }], ...(caption ? { caption } : {}) },
  });
  const reads = (paper: object) => {
    vi.spyOn(llm, "available").mockReturnValue(true);
    vi.spyOn(llm, "explain").mockResolvedValue(null);
    vi.spyOn(llm, "speak").mockResolvedValue(null);
    vi.spyOn(llm, "readNotice").mockResolvedValue({ legible: true, lang: "en", check: "agreed", ...paper } as never);
  };

  it("reads the largest size of the photo and explains the order", async () => {
    reads({ kind: "order", orderText: ORDER });
    await send(photoMsg());
    expect(calls.find((c) => c.method === "getFile")?.body.file_id).toBe("big");
    expect(sent()).toHaveLength(1);
    expect((await turns.list({ limit: 1 }))[0]).toMatchObject({ replyKind: "order_explained" });
  });

  it("a question sent with the photo is answered after it, from the paper", async () => {
    reads({ kind: "order", orderText: ORDER });
    const converse = vi.spyOn(llm, "converse").mockResolvedValue({ intent: "other", slots: {}, lang: "en", confidence: 0.9, by: "llm", reply: "The order says Rs. 500 is to be paid to the plaintiff.", guidance: false } as never);
    await send(photoMsg("how much do I have to pay?"));
    expect(converse).toHaveBeenCalled();
    expect(sent()).toHaveLength(2);
    expect(String(sent()[1].body.text)).toContain("500");
  });

  it("'explain this' sent with an order is not answered twice", async () => {
    reads({ kind: "order", orderText: ORDER });
    await send(photoMsg("explain my order"));
    expect(sent()).toHaveLength(1);
  });

  it("a caption with no question waits on the yes / no the photo asked", async () => {
    reads({ kind: "notice", petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi", court: "Civil Court, Gaya", nextDate: new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10) });
    await send(photoMsg("my notice"));
    expect(sent()).toHaveLength(1);
  });

  it("a picture that isn't a court paper says so", async () => {
    reads({ kind: "other" });
    await send(photoMsg("what is this"));
    expect(sent()).toHaveLength(1);
    expect((await turns.list({ limit: 1 }))[0]).toMatchObject({ replyKind: "photo_other" });
  });
});
