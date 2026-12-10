// Points the Telegram bot at {PUBLIC_BASE_URL}/api/telegram, with the same
// secret the app checks, and sets the bot's command menu.
//   npm run telegram:webhook            (reads .env.local if present)
//   npm run telegram:webhook -- --info  (shows the current webhook only)

import crypto from "node:crypto";

const token = process.env.TELEGRAM_BOT_TOKEN;
const base = (process.env.PUBLIC_BASE_URL ?? "").replace(/\/+$/, "");
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set.");
  process.exit(1);
}
// Must match config.telegram.webhookSecret in src/platform/config.ts.
const secret = process.env.TELEGRAM_WEBHOOK_SECRET || crypto.createHash("sha256").update(`tareekh-webhook:${token}`).digest("hex").slice(0, 48);

async function call(method, body = {}) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`${method}: ${json.description}`);
  return json.result;
}

const me = await call("getMe");
console.log(`Bot: @${me.username}`);
if (!process.argv.includes("--info")) {
  if (!/^https:\/\//.test(base)) {
    console.error("PUBLIC_BASE_URL must be an https address Telegram can reach.");
    process.exit(1);
  }
  await call("setWebhook", { url: `${base}/api/telegram`, secret_token: secret, allowed_updates: ["message", "callback_query"], drop_pending_updates: true });
  await call("setMyCommands", { commands: [{ command: "start", description: "Start again / फिर से शुरू करें" }] });
}
const info = await call("getWebhookInfo");
console.log(`Webhook: ${info.url || "(none)"}; pending: ${info.pending_update_count}${info.last_error_message ? `; last error: ${info.last_error_message}` : ""}`);
