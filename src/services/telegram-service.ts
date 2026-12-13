// The Telegram bot: a thin channel over the same conversation as the app,
// the phone line and WhatsApp. Voice notes, photos of court papers and typed
// messages go in; the reply comes back as text with tap buttons, then as a
// voice note. Reminders reach the same chat, at any time and for free.

import crypto from "node:crypto";
import { messaging } from "@/adapters";
import { telegram, toTelegramContact, type TelegramButton } from "@/adapters/messaging/telegram";
import { config } from "@/platform/config";
import { log, maskContact } from "@/platform/logger";
import { people } from "@/platform/repositories/people";
import { linkCodes, links } from "@/platform/repositories/links";
import { take } from "@/platform/rate-limit";
import { linkService } from "@/services/link-service";
import { sessions } from "@/platform/repositories/sessions";
import { leases } from "@/platform/repositories/leases";
import { outboxService } from "@/services/outbox-service";
import { LANGS } from "@/core/i18n/languages";
import { phrases } from "@/core/i18n/phrases";
import { ui } from "@/core/i18n/ui";
import { LANG_CODES, type Lang } from "@/core/domain/types";
import { runTurn, type TurnInput, type TurnResult } from "@/services/turn-service";
import { understandByRules } from "@/core/nlu/rules";
import { asksSomething } from "@/core/diary/parse";

const logger = log.child("telegram");

type TgFile = { file_id: string; file_size?: number; mime_type?: string };
type TgMessage = {
  message_id: number;
  chat: { id: number; type: string };
  from?: { id: number; language_code?: string; is_bot?: boolean };
  text?: string;
  caption?: string;
  voice?: TgFile;
  audio?: TgFile;
  photo?: (TgFile & { width: number; height: number })[];
  document?: TgFile;
};
type TgUser = { id: number; language_code?: string; first_name?: string; username?: string };

export type TelegramUpdate = {
  update_id: number;
  message?: TgMessage;
  callback_query?: { id: string; from: TgUser; data?: string; message?: { message_id: number; chat: { id: number } } };
};

/** How long a tapped button stays used up. */
const TAP_MEMORY_MS = 7 * 24 * 60 * 60 * 1000;

const sessionOf = (chatId: number | string) => `tg-${chatId}`;

/** Telegram's app language, if Tareekh speaks it. Only used for a new chat. */
function langOf(code?: string): Lang | undefined {
  const base = code?.toLowerCase().split("-")[0];
  return base && base in LANGS ? (base as Lang) : undefined;
}

/**
 * Telegram retries an update it thinks we missed, and on Vercel each request
 * may reach a different server: answer each one once. Memory is the fast
 * path; the database claim (a lease named tg-update:<id>, removed by cleanup
 * after CLEANUP_AFTER_MINUTES) holds across servers.
 */
const seen = new Set<number>();
/** Tests only: what a second server, with its own memory, would see. */
export function forgetSeenUpdates(): void {
  seen.clear();
}
async function firstTime(updateId: number): Promise<boolean> {
  if (seen.has(updateId)) return false;
  seen.add(updateId);
  if (seen.size > 500) seen.delete(seen.values().next().value as number);
  // A holder of its own: a lease is renewed for the same holder, which would let a repeat through.
  return leases.acquire(`tg-update:${updateId}`, crypto.randomUUID(), config.cleanup.afterMinutes * 60_000);
}

/** All ten languages, each written in its own script, two to a row. */
function languageButtons(): TelegramButton[][] {
  const all = LANG_CODES.map((code) => ({ text: LANGS[code].native, data: `l:${code}` }));
  const rows: TelegramButton[][] = [];
  for (let i = 0; i < all.length; i += 2) rows.push(all.slice(i, i + 2));
  return rows;
}

/** Shown with /language, before anyone has picked: every language at once. */
export const CHOOSE_LANGUAGE = "भाषा चुनें · Choose your language · ভাষা বেছে নিন · மொழியைத் தேர்ந்தெடுக்கவும் · भाषा निवडा · భాషను ఎంచుకోండి · ભાષા પસંદ કરો · ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ · ഭാഷ തിരഞ്ഞെടുക്കുക · ਭਾਸ਼ਾ ਚੁਣੋ";

/** Stages where the next thing Tareekh expects is a yes or a no. */
const YES_NO_STAGES = new Set(["confirm", "remind_offer", "advice_offer", "assist_offer", "stop_offer", "confirm_phone", "diary_offer", "keep_offer", "lawyer_offer"]);

async function buttonsFor(result: TurnResult, sessionId: string): Promise<TelegramButton[][] | undefined> {
  if (result.options?.length) return result.options.map((o, i) => [{ text: o.label, data: `c:${i}` }]);
  const session = await sessions.get(sessionId);
  if (!session || !YES_NO_STAGES.has(session.stage)) return undefined;
  const l = ui(result.lang);
  // "Yes, that's right" fits a confirmation; elsewhere a plain "Yes".
  const yes = session.stage === "confirm" ? l.yes : l.yes.split(/[,،]/)[0].trim();
  return [[{ text: yes, data: "yes" }, { text: l.no, data: "no" }]];
}

/**
 * Whether the words sent with a photo need an answer of their own after the
 * photo's reply: a question ("how much do I pay?"), or a command the rules
 * know. Not a label ("my notice"), not "explain this" with an order (it just
 * was), and not a command while the reply waits on a yes or no.
 */
export async function captionStillAsks(caption: string, result: TurnResult, sessionId: string): Promise<boolean> {
  if (["photo_unavailable", "blurry", "photo_other"].includes(result.kind)) return false;
  const rules = understandByRules(caption, "idle", result.lang);
  if (result.kind === "order_explained" && rules.intent === "explain_order") return false;
  // "My notice", "see this": a label, not a question.
  if (asksSomething(caption)) return true;
  if (rules.confidence < 0.75 || ["case_query", "provide_cnr", "other", "yes", "no"].includes(rules.intent)) return false;
  const session = await sessions.get(sessionId);
  return !(session && YES_NO_STAGES.has(session.stage));
}

/** The reply as text: the date line first, then what was said, then provenance. */
export function telegramBody(result: TurnResult, opts: { heard?: string } = {}): string {
  const l = ui(result.lang);
  let body = result.text;
  if (result.card) {
    const head = result.card.next ? `📅 ${l.nextDate}: ${result.card.next.label}, ${result.card.next.weekday}\n\n` : "";
    body = `${head}${result.text}\n\n${phrases(result.lang).needsCheck}`;
    const src = result.card.source;
    if (src.kind !== "sample") {
      // Where the answer came from and when the court record was checked, as on the web.
      const when = new Intl.DateTimeFormat(LANGS[result.lang].bcp47, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(src.observedAt));
      body += `\n(${src.kind === "live" && !result.card.outdated ? l.liveData : l.savedCopy} · ${l.checked} ${when})`;
    }
  }
  // The general-advice note, last and set apart.
  if (result.footnote) body += `\n\n* ${result.footnote}`;
  // A voice note's words as heard, first: a misheard case number is caught before the answer is trusted.
  const heard = opts.heard?.replace(/\s+/g, " ").trim();
  if (heard) body = `🎙 “${heard.length > 300 ? `${heard.slice(0, 300)}…` : heard}”\n\n${body}`;
  return body;
}

async function reply(chatId: number, sessionId: string, result: TurnResult, buttons?: TelegramButton[][], heard?: string): Promise<void> {
  // The turn decided whether to speak (only to a voice note, by default).
  await messaging.sendTelegram(toTelegramContact(chatId), telegramBody(result, { heard }), result.speech.url, buttons ?? (await buttonsFor(result, sessionId)));
}

/**
 * Digit codes are one in a million: 5 tries per chat per 10 minutes, and
 * after 30 wrong guesses across all chats in 10 minutes (counted in the
 * database) digit codes pause. The one-tap link keeps working meanwhile.
 */
const DIGIT_TRIES = { capacity: 5, perMinute: 0.5 };
const DIGIT_FAILURES_ALL = 30;
const lastDigitCode = new Map<number, { ownerId: string; cnr?: string }>();

/**
 * Six digits while a code is waiting: link if they match. A bare number
 * that matches nothing goes on as an ordinary message (it may be part of a
 * case number); only "/link 123456" is answered with "that code didn't
 * work". Every try counts toward the limits either way.
 */
async function tryDigits(chatId: number, digits: string, asked: boolean): Promise<boolean> {
  let code: { ownerId: string; cnr?: string } | null = null;
  if (take(`tg-digits:${chatId}`, DIGIT_TRIES)) {
    // Counted first, then checked: guesses arriving together see each other.
    const mark = await linkCodes.noteDigitGuess();
    if ((await linkCodes.recentDigitFailures()) <= DIGIT_FAILURES_ALL) code = await linkCodes.consume(digits, "digits");
    if (code) await linkCodes.forgetDigitGuess(mark);
  }
  if (code) lastDigitCode.set(chatId, code);
  return Boolean(code) || asked;
}

/**
 * /start <token> from the app's "Continue on Telegram": the link may have
 * been forwarded by someone else, so ask before joining. The Yes button
 * carries a fresh one-time token for the same browser.
 */
async function askToLink(chatId: number, lang: Lang, code: { ownerId: string; cnr?: string } | null): Promise<void> {
  const p = phrases(lang);
  if (!code || /^(tg|wa|call)-/.test(code.ownerId)) {
    await telegram.sendText(String(chatId), p.codeBad);
    return;
  }
  const again = await linkCodes.create("token", code.ownerId, code.cnr);
  const l = ui(lang);
  await telegram.sendText(String(chatId), p.linkConfirm, [[{ text: l.yes.split(/[,،]/)[0].trim(), data: `lk:${again.code}` }, { text: l.no, data: "lk:-" }]]);
}

/**
 * How the browser is shown who is asking. A @username is unique and only
 * Telegram can give it; a first name anyone can choose, so it never shows an
 * "@" and is marked as having no username. Never a link.
 */
function nameOf(who: TgUser | undefined): string {
  if (who?.username && /^[A-Za-z0-9_]{3,32}$/.test(who.username)) return `@${who.username}`;
  const plain = (who?.first_name ?? "").replace(/\b(?:https?:\/\/|www\.)\S*/gi, " ").replace(/[<>@＠]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  return `${plain || "Telegram"} (no username)`;
}

/**
 * Yes in the chat to a browser's code (/start <token>, /link 123456 or the
 * digits). Whoever sees a code could send it, so the browser must say yes
 * too: the chat waits, and the browser is shown who is asking.
 */
async function offerLink(chatId: number, sessionId: string, lang: Lang, who: TgUser | undefined, code: { ownerId: string; cnr?: string } | null): Promise<void> {
  const p = phrases(lang);
  // Only a browser's code links here; one made by /link in a chat does not.
  if (!code || /^(tg|wa|call)-/.test(code.ownerId) || !(await linkCodes.offer(code.ownerId, sessionId, nameOf(who), { cnr: code.cnr, lang }))) {
    await telegram.sendText(String(chatId), p.codeBad);
    return;
  }
  await telegram.sendText(String(chatId), p.linkFinishInApp);
}

const chatOf = (conversationId: string) => Number(conversationId.replace(/^tg-/, ""));

/** Yes in the browser: join it to the chat, then answer the case it was showing. False if nothing was waiting. */
export async function finishLinkInApp(webOwnerId: string): Promise<boolean> {
  const offer = await linkCodes.takeOffer(webOwnerId);
  if (!offer) return false;
  const sessionId = offer.conversationId;
  const chatId = chatOf(sessionId);
  const contact = toTelegramContact(chatId);
  // The chat's own language, as it was when it said yes.
  const lang = (await sessions.get(await links.conversationFor(sessionId)))?.lang ?? langOf(offer.lang) ?? "hi";
  await linkService.join(webOwnerId, sessionId);
  await telegram.sendText(String(chatId), phrases(lang).linked);
  // From now on the chat's conversation is the account's.
  const conv = await links.conversationFor(sessionId);
  logger.info("telegram linked to the app", { contact: maskContact(contact) });
  if (!offer.cnr) return true;
  // The person was looking at this case in the app: they have seen it is theirs.
  const s = await sessions.getOrCreate(conv, "telegram", lang, contact);
  s.stage = "confirm";
  s.pendingCnr = offer.cnr;
  await sessions.save(s);
  const result = await runTurn({ sessionId, channel: "telegram", phone: contact, source: "telegram", clientKey: contact, action: "yes" });
  await reply(chatId, conv, result);
  if (result.reminder) await outboxService.sendDueFor(contact);
  return true;
}

/** No in the browser: nothing is joined, and the chat is told. */
export async function declineLinkInApp(webOwnerId: string): Promise<boolean> {
  const offer = await linkCodes.takeOffer(webOwnerId);
  if (!offer) return false;
  const lang = (await sessions.get(await links.conversationFor(offer.conversationId)))?.lang ?? langOf(offer.lang) ?? "hi";
  await telegram.sendText(String(chatOf(offer.conversationId)), phrases(lang).linkDeclined);
  return true;
}

/** Handles one update from Telegram. Never throws: failures are logged. */
export async function telegramUpdate(update: TelegramUpdate): Promise<void> {
  if (!(await firstTime(update.update_id))) return;
  const tapped = update.callback_query;
  const message = update.message;
  const chatId = tapped?.message?.chat.id ?? message?.chat.id;
  if (chatId === undefined || message?.from?.is_bot) return;
  if (message && message.chat.type !== "private") return; // One person, one case file.
  const sessionId = sessionOf(chatId);
  const contact = toTelegramContact(chatId);
  // A chat linked to an account speaks as the account: its conversation is the account's.
  const conv = await links.conversationFor(sessionId);
  const existing = await sessions.get(conv);
  // The phone's language is only a first guess: writing or speaking in
  // another language still switches, until the person picks one.
  const base: Pick<TurnInput, "sessionId" | "channel" | "phone" | "source" | "clientKey" | "defaultLang"> = {
    sessionId,
    channel: "telegram",
    phone: contact,
    source: "telegram",
    clientKey: contact,
    defaultLang: existing ? undefined : langOf(tapped?.from.language_code ?? message?.from?.language_code),
  };

  try {
    let input: TurnInput | null = null;
    let extraButtons: TelegramButton[][] | undefined;
    // What they wrote with a photo ("what does this mean?", "is my date changed?").
    let caption: string | undefined;
    if (tapped) {
      await telegram.answerCallback(tapped.id);
      // Buttons answer one question once. A double tap, or a tap on an old
      // message, would otherwise be answered again; the claim lives in the
      // database, so it holds when the taps reach different servers.
      const messageId = tapped.message?.message_id;
      if (messageId !== undefined) {
        if (!(await leases.acquire(`tg-tap:${chatId}:${messageId}`, tapped.id, TAP_MEMORY_MS))) return;
        void telegram.clearButtons(String(chatId), messageId);
      }
      const data = tapped.data ?? "";
      if (data.startsWith("lk:")) {
        // The answer to "Link this chat to the app?"; No simply leaves it.
        if (data !== "lk:-") await offerLink(chatId, sessionId, existing?.lang ?? base.defaultLang ?? "hi", tapped.from, await linkCodes.consume(data.slice(3), "token"));
        return;
      }
      if (data === "yes" || data === "no") input = { ...base, action: data };
      // A picked language: start again in it, and stop switching.
      else if (data.startsWith("l:") && (LANG_CODES as readonly string[]).includes(data.slice(2))) input = { ...base, action: "reset", lang: data.slice(2) as Lang };
      else if (data.startsWith("c:")) {
        const choice = existing?.candidates?.[Number(data.slice(2))];
        input = choice ? { ...base, action: "choose", choice } : { ...base, text: "" };
      }
    } else if (message) {
      void telegram.typing(String(chatId));
      const text = (message.text ?? "").trim();
      const voice = message.voice ?? message.audio;
      const picture = message.photo?.length ? message.photo[message.photo.length - 1] : message.document?.mime_type?.startsWith("image/") ? message.document : undefined;
      const lang = existing?.lang ?? base.defaultLang ?? "hi";
      const startToken = /^\/start\s+([A-Za-z0-9_-]{16,64})$/.exec(text)?.[1];
      // "850324", or as people retype it: "850 324", "850-324".
      const typed = /^(?:\/link\s+)?(\d{3})[\s-]?(\d{3})$/i.exec(text);
      const digits = typed ? `${typed[1]}${typed[2]}` : undefined;
      if (/^\/(language|lang|bhasha)\b/i.test(text)) {
        await telegram.sendText(String(chatId), CHOOSE_LANGUAGE, languageButtons());
        return;
      } else if (startToken) {
        await askToLink(chatId, lang, await linkCodes.consume(startToken, "token"));
        return;
      } else if (digits && (text.startsWith("/") || (await linkCodes.digitsLive())) && (await tryDigits(chatId, digits, text.startsWith("/")))) {
        const code = lastDigitCode.get(chatId) ?? null;
        lastDigitCode.delete(chatId);
        // Asked in the chat first, as for a one-tap link: Yes links, No doesn't.
        await askToLink(chatId, lang, code);
        return;
      } else if (/^\/link\b/i.test(text)) {
        const { code } = await linkCodes.create("token", sessionId, existing?.lastCnr);
        await telegram.sendText(String(chatId), phrases(lang).linkHere(`${config.publicBaseUrl}/?link=${code}`));
        return;
      } else if (/^\/unlink\b/i.test(text)) {
        await linkService.unlinkTelegram(sessionId);
        await telegram.sendText(String(chatId), phrases(lang).unlinked);
        return;
      } else if (/^\/(start|help)\b/.test(text)) {
        // The greeting comes with the language buttons, so anyone can switch at once.
        input = { ...base, action: "reset" };
        extraButtons = languageButtons();
      } else if (voice) {
        await people.setPrefersVoice(sessionId, true).catch(() => undefined);
        const data = await telegram.download(voice.file_id);
        input = data ? { ...base, audio: { data, mimeType: voice.mime_type ?? "audio/ogg" } } : { ...base, text: "" };
      } else if (picture) {
        const data = await telegram.download(picture.file_id);
        caption = message.caption?.trim() || undefined;
        input = data ? { ...base, image: { data, mediaType: picture.mime_type ?? "image/jpeg" } } : { ...base, text: caption ?? "" };
        if (!data) caption = undefined;
      } else if (text) {
        await people.setPrefersVoice(sessionId, false).catch(() => undefined);
        // "1" or "2" still picks from a list, for people who type.
        const choice = existing?.stage === "choose" && /^[1-9]$/.test(text) ? existing.candidates?.[Number(text) - 1] : undefined;
        input = choice ? { ...base, action: "choose", choice } : { ...base, text };
      }
    }
    if (!input) return;
    const result = await runTurn(input);
    // Asked which language: offer all ten as buttons too. A voice note's reply starts with what was heard.
    await reply(chatId, conv, result, result.kind === "ask_language" ? languageButtons() : extraButtons, input.audio ? result.transcript : undefined);
    logger.info("telegram turn", { contact: maskContact(contact), kind: result.kind });
    // The question sent with the photo, answered next with the paper in mind.
    if (caption && (await captionStillAsks(caption, result, conv))) {
      const answer = await runTurn({ ...base, text: caption.slice(0, 1000) });
      await reply(chatId, conv, answer);
      logger.info("telegram turn", { contact: maskContact(contact), kind: answer.kind, caption: true });
    }
    // A reminder already due (the hearing is close) goes out now, after the reply.
    if (result.reminder) await outboxService.sendDueFor(contact);
    if (tapped) await leases.sweep("tg-tap:").catch(() => undefined);
  } catch (err) {
    logger.error("telegram turn failed", { contact: maskContact(contact), err });
  }
}
