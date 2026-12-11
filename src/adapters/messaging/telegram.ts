// Telegram Bot API: text with tap buttons, voice notes uploaded as bytes, and
// downloads of the voice notes and photos people send. Free, no templates and
// no 24-hour window, so reminders can go out at any time.
// https://core.telegram.org/bots/api

import { config } from "@/platform/config";
import { AppError } from "@/platform/errors";
import { RecipientError } from "@/platform/registry";

/** Telegram's address; TELEGRAM_API_BASE points it at a stand-in for the live smoke test. */
const apiBase = () => (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/+$/, "");

/** A row of tap buttons; `data` comes back in the callback_query (max 64 bytes). */
export type TelegramButton = { text: string; data: string };

/** Telegram chats are stored as contacts with this prefix: "tg:123456789". */
export const TG_PREFIX = "tg:";
export const toTelegramContact = (chatId: number | string) => `${TG_PREFIX}${chatId}`;
export const chatIdOf = (contact: string) => contact.replace(/^tg:/, "");
export const isTelegramContact = (contact: string) => contact.startsWith(TG_PREFIX);

function token(): string {
  const t = config.telegram.botToken;
  if (!t) throw new AppError("KEY_NOT_SET", "TELEGRAM_BOT_TOKEN is not set.");
  return t;
}

type ApiReply<T> = { ok: boolean; result?: T; description?: string; error_code?: number };

async function api<T>(method: string, body: Record<string, unknown> | FormData): Promise<T> {
  const isForm = body instanceof FormData;
  const res = await fetch(`${apiBase()}/bot${token()}/${method}`, {
    method: "POST",
    headers: isForm ? undefined : { "Content-Type": "application/json" },
    body: isForm ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }))) as ApiReply<T>;
  if (!json.ok) {
    // The description never contains the token; the URL (which does) is not included.
    const message = `Telegram ${method} failed: ${json.error_code ?? res.status} ${json.description ?? ""}`.trim();
    if (recipientProblem(json.error_code ?? res.status, json.description)) throw new RecipientError(message);
    throw new Error(message);
  }
  return json.result as T;
}

/** 403: the person blocked the bot or deleted their account. 400 "chat not found": no such chat. */
function recipientProblem(code: number, description = ""): boolean {
  return code === 403 || (code === 400 && /chat not found|user not found|PEER_ID_INVALID/i.test(description));
}

const keyboard = (rows?: TelegramButton[][]) =>
  rows?.length ? { inline_keyboard: rows.map((row) => row.map((b) => ({ text: b.text, callback_data: b.data }))) } : undefined;

export const telegram = {
  async sendText(chatId: string, text: string, buttons?: TelegramButton[][]): Promise<number> {
    // Telegram's limit is 4096 characters a message.
    const m = await api<{ message_id: number }>("sendMessage", {
      chat_id: chatId,
      text: text.slice(0, 4096),
      reply_markup: keyboard(buttons),
      link_preview_options: { is_disabled: true },
    });
    return m.message_id;
  },

  /** MP3 and OGG/Opus play as a voice note; anything else is sent as an audio file. */
  async sendAudio(chatId: string, audio: { data: Buffer; mime: string }): Promise<number> {
    const voice = /mpeg|mp3|ogg|opus|m4a|mp4/.test(audio.mime);
    const ext = /wav/.test(audio.mime) ? "wav" : /ogg|opus/.test(audio.mime) ? "ogg" : "mp3";
    const form = new FormData();
    form.set("chat_id", chatId);
    form.set(voice ? "voice" : "audio", new Blob([new Uint8Array(audio.data)], { type: audio.mime }), `tareekh.${ext}`);
    const m = await api<{ message_id: number }>(voice ? "sendVoice" : "sendAudio", form);
    return m.message_id;
  },

  /** Stops the spinner on a tapped button. */
  async answerCallback(callbackQueryId: string): Promise<void> {
    await api("answerCallbackQuery", { callback_query_id: callbackQueryId }).catch(() => undefined);
  },

  /** Takes the buttons off a message, once one of them has been tapped. */
  async clearButtons(chatId: string, messageId: number): Promise<void> {
    await api("editMessageReplyMarkup", { chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } }).catch(() => undefined);
  },

  async typing(chatId: string, action: "typing" | "record_voice" = "typing"): Promise<void> {
    await api("sendChatAction", { chat_id: chatId, action }).catch(() => undefined);
  },

  /** Downloads a file someone sent (voice note, photo). Limit 20 MB on the Bot API. */
  async download(fileId: string): Promise<Buffer | null> {
    try {
      const f = await api<{ file_path?: string; file_size?: number }>("getFile", { file_id: fileId });
      if (!f.file_path || (f.file_size ?? 0) > 20 * 1024 * 1024) return null;
      const res = await fetch(`${apiBase()}/file/bot${token()}/${f.file_path}`, { signal: AbortSignal.timeout(30_000) });
      return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
    } catch {
      return null;
    }
  },

  /** Points Telegram at our webhook, with the secret it must send back. */
  async setWebhook(url: string): Promise<void> {
    await api("setWebhook", {
      url,
      secret_token: config.telegram.webhookSecret,
      allowed_updates: ["message", "callback_query"],
      drop_pending_updates: true,
    });
  },

  async getWebhookInfo(): Promise<{ url: string; pending_update_count: number; last_error_message?: string; last_error_date?: number }> {
    return api("getWebhookInfo", {});
  },

  async getMe(): Promise<{ username: string; first_name: string }> {
    return api("getMe", {});
  },

  async setCommands(commands: { command: string; description: string }[]): Promise<void> {
    await api("setMyCommands", { commands });
  },
};
