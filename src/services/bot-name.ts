// The bot's @username, for t.me links: from TELEGRAM_BOT_USERNAME, or asked
// of Telegram once per server.

import { telegram } from "@/adapters/messaging/telegram";
import { config } from "@/platform/config";

let asked: Promise<string | undefined> | undefined;

export async function botUsername(): Promise<string | undefined> {
  if (!config.telegram.botToken) return undefined;
  if (config.telegram.botUsername) return config.telegram.botUsername;
  asked ??= telegram
    .getMe()
    .then((me) => me.username)
    .catch(() => {
      asked = undefined;
      return undefined;
    });
  return asked;
}
