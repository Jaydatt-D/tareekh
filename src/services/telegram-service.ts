// The Telegram bot: a thin channel over the same conversation as the app,
// the phone line and WhatsApp. Voice notes, photos of court papers and typed
// messages go in; the reply comes back as text with tap buttons, then as a
// voice note. Reminders reach the same chat, at any time and for free.

import { messaging, speech } from "@/adapters";
import { telegram, toTelegramContact, type TelegramButton } from "@/adapters/messaging/telegram";
import { log, maskContact } from "@/platform/logger";
import { sessions } from "@/platform/repositories/sessions";
import { LANGS } from "@/core/i18n/languages";
import { phrases } from "@/core/i18n/phrases";
import { ui } from "@/core/i18n/ui";
import type { Lang } from "@/core/domain/types";
import { runTurn, type TurnInput, type TurnResult } from "@/services/turn-service";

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
export type TelegramUpdate = {
  update_id: number;
  message?: TgMessage;
  callback_query?: { id: string; from: { id: number; language_code?: string }; data?: string; message?: { chat: { id: number } } };
};

const sessionOf = (chatId: number | string) => `tg-${chatId}`;

/** Telegram's app language, if Tareekh speaks it. Only used for a new chat. */
function langOf(code?: string): Lang | undefined {
  const base = code?.toLowerCase().split("-")[0];
  return base && base in LANGS ? (base as Lang) : undefined;
}

/** Telegram retries an update it thinks we missed; answer each one once. */
const seen = new Set<number>();
function firstTime(updateId: number): boolean {
  if (seen.has(updateId)) return false;
  seen.add(updateId);
  if (seen.size > 500) seen.delete(seen.values().next().value as number);
  return true;
}

/** Stages where the next thing Tareekh expects is a yes or a no. */
const YES_NO_STAGES = new Set(["confirm", "remind_offer", "advice_offer", "assist_offer"]);

async function buttonsFor(result: TurnResult, sessionId: string): Promise<TelegramButton[][] | undefined> {
  if (result.options?.length) return result.options.map((o, i) => [{ text: o.label, data: `c:${i}` }]);
  const session = await sessions.get(sessionId);
  if (!session || !YES_NO_STAGES.has(session.stage)) return undefined;
  const l = ui(result.lang);
  // "Yes, that's right" fits a confirmation; elsewhere a plain "Yes".
  const yes = session.stage === "confirm" ? l.yes : l.yes.split(/[,،]/)[0].trim();
  return [[{ text: yes, data: "yes" }, { text: l.no, data: "no" }]];
}

/** The reply as text: the date line first, then what was said, then provenance. */
export function telegramBody(result: TurnResult): string {
  const l = ui(result.lang);
  let body = result.text;
  if (result.card) {
    const head = result.card.next ? `📅 ${l.nextDate}: ${result.card.next.label}, ${result.card.next.weekday}\n\n` : "";
    body = `${head}${result.text}\n\n${phrases(result.lang).needsCheck}`;
    if (result.card.source.kind === "sample") body += `\n(${l.sampleData})`;
  }
  return body;
}

async function reply(chatId: number, sessionId: string, result: TurnResult): Promise<void> {
  const audio = result.speech.url ? { url: result.speech.url } : await speech.synthesize(result.text, result.lang).catch(() => null);
  await messaging.sendTelegram(toTelegramContact(chatId), telegramBody(result), audio?.url, await buttonsFor(result, sessionId));
}

/** Handles one update from Telegram. Never throws: failures are logged. */
export async function telegramUpdate(update: TelegramUpdate): Promise<void> {
  if (!firstTime(update.update_id)) return;
  const tapped = update.callback_query;
  const message = update.message;
  const chatId = tapped?.message?.chat.id ?? message?.chat.id;
  if (chatId === undefined || message?.from?.is_bot) return;
  if (message && message.chat.type !== "private") return; // One person, one case file.
  const sessionId = sessionOf(chatId);
  const contact = toTelegramContact(chatId);
  const existing = await sessions.get(sessionId);
  const lang = existing ? undefined : langOf(tapped?.from.language_code ?? message?.from?.language_code);
  const base: Pick<TurnInput, "sessionId" | "channel" | "phone" | "source" | "clientKey" | "lang"> = {
    sessionId,
    channel: "telegram",
    phone: contact,
    source: "telegram",
    clientKey: contact,
    lang,
  };

  try {
    let input: TurnInput | null = null;
    if (tapped) {
      await telegram.answerCallback(tapped.id);
      const data = tapped.data ?? "";
      if (data === "yes" || data === "no") input = { ...base, action: data };
      else if (data.startsWith("c:")) {
        const choice = existing?.candidates?.[Number(data.slice(2))];
        input = choice ? { ...base, action: "choose", choice } : { ...base, text: "" };
      }
    } else if (message) {
      void telegram.typing(String(chatId));
      const text = (message.text ?? "").trim();
      const voice = message.voice ?? message.audio;
      const picture = message.photo?.length ? message.photo[message.photo.length - 1] : message.document?.mime_type?.startsWith("image/") ? message.document : undefined;
      if (/^\/(start|help)\b/.test(text)) {
        input = { ...base, action: "reset" };
      } else if (voice) {
        const data = await telegram.download(voice.file_id);
        input = data ? { ...base, audio: { data, mimeType: voice.mime_type ?? "audio/ogg" } } : { ...base, text: "" };
      } else if (picture) {
        const data = await telegram.download(picture.file_id);
        input = data ? { ...base, image: { data, mediaType: picture.mime_type ?? "image/jpeg" } } : { ...base, text: "" };
      } else if (text) {
        // "1" or "2" still picks from a list, for people who type.
        const choice = existing?.stage === "choose" && /^[1-9]$/.test(text) ? existing.candidates?.[Number(text) - 1] : undefined;
        input = choice ? { ...base, action: "choose", choice } : { ...base, text };
      }
    }
    if (!input) return;
    const result = await runTurn(input);
    await reply(chatId, sessionId, result);
    logger.info("telegram turn", { contact: maskContact(contact), kind: result.kind });
  } catch (err) {
    logger.error("telegram turn failed", { contact: maskContact(contact), err });
  }
}
