// Telegram bot webhook. Point the bot here with `npm run telegram:webhook`
// (it calls setWebhook with {PUBLIC_BASE_URL}/api/telegram and our secret).
// We answer Telegram at once and reply through the Bot API afterwards.

import crypto from "node:crypto";
import { after } from "next/server";
import { config } from "@/platform/config";
import { newRequestId } from "@/platform/http";
import { log, runWithContext } from "@/platform/logger";
import { take, LIMITS } from "@/platform/rate-limit";
import { telegramUpdate, type TelegramUpdate } from "@/services/telegram-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The reply (speech to text, the answer, a voice note) runs after the response.
export const maxDuration = 60;

function sameSecret(given: string | null, expected: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const secret = config.telegram.webhookSecret;
  if (!config.telegram.botToken || !secret) return new Response("Telegram is not set up", { status: 404 });
  if (!sameSecret(req.headers.get("x-telegram-bot-api-secret-token"), secret)) {
    log.warn("rejected Telegram webhook with a bad secret", { component: "telegram" });
    return new Response("Forbidden", { status: 403 });
  }
  let update: TelegramUpdate;
  try {
    update = (await req.json()) as TelegramUpdate;
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (typeof update?.update_id !== "number") return new Response("Bad request", { status: 400 });
  // Every update comes from Telegram's own servers, so the limit is per chat,
  // not per address. A flooding chat's update is answered "ok" and dropped:
  // an error would make Telegram retry it, holding up everyone else's.
  const chatId = update.message?.chat.id ?? update.callback_query?.message?.chat.id ?? update.callback_query?.from.id;
  if (chatId !== undefined && !take(`tg-chat:${chatId}`, LIMITS.webhookPerChat)) {
    log.warn("telegram chat over its rate limit; update dropped", { component: "telegram" });
    return new Response("ok");
  }
  const requestId = newRequestId();
  after(() => runWithContext({ requestId }, () => telegramUpdate(update)));
  return new Response("ok");
}
