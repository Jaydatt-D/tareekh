// A live check of a deployed Tareekh: the Telegram bot answers three
// messages and the background tick runs.
//   npm run smoke:live -- https://your-site.vercel.app
// Needs in .env: TELEGRAM_BOT_TOKEN, SMOKE_TELEGRAM_CHAT_ID (your own chat
// with the bot: it will receive the replies), CRON_SECRET, and the same
// database as the site (DATABASE_URL, or DATA_DIR for a local run).
// Prints one line per step and never prints a secret.

import fs from "node:fs";

if (fs.existsSync(".env")) process.loadEnvFile(".env");

const base = (process.argv[2] ?? process.env.PUBLIC_BASE_URL ?? "").replace(/\/+$/, "");
const chat = process.env.SMOKE_TELEGRAM_CHAT_ID;

let failed = false;
const mark = (ok: boolean, step: string, detail = "") => {
  if (!ok) failed = true;
  console.log(`${ok ? "✓" : "✗"} ${step}${detail ? ` (${detail})` : ""}`);
};

async function main() {
  // Only the host is ever printed; an address with user:password is refused.
  let host = "";
  try {
    const u = new URL(base);
    if (u.username || u.password) throw new Error("credentials in the address");
    host = u.host;
  } catch {
    console.log("✗ give the site address: npm run smoke:live -- https://your-site");
    process.exit(1);
  }
  if (!chat || !/^-?\d+$/.test(chat)) {
    console.log("✗ set SMOKE_TELEGRAM_CHAT_ID to your own chat id with the bot");
    process.exit(1);
  }
  console.log(`Checking ${host}`);

  const { config } = await import("@/platform/config");
  const { store } = await import("@/platform/db");
  const { sessionHash } = await import("@/platform/repositories/turns");
  const secret = config.telegram.webhookSecret;
  mark(Boolean(config.telegram.botToken && secret), "bot token and webhook secret are set");
  if (failed) process.exit(1);

  const db = await store();
  const hash = sessionHash(`tg-${chat}`);
  const since = new Date(Date.now() - 1000).toISOString();
  const count = async () => Number((await db.get<{ n: unknown }>("SELECT COUNT(*) AS n FROM turns WHERE session_id = ? AND created_at >= ?", hash, since))?.n ?? 0);

  const messages = ["/start", "BRPT010012342023", "my old cases"];
  let updateId = 900_000_000 + Math.floor(Math.random() * 90_000_000);
  for (const text of messages) {
    const before = await count();
    const res = await fetch(`${base}/api/telegram`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret! },
      body: JSON.stringify({
        update_id: updateId++,
        message: { message_id: updateId, date: Math.floor(Date.now() / 1000), chat: { id: Number(chat), type: "private" }, from: { id: Number(chat), is_bot: false, first_name: "Smoke", language_code: "en" }, text },
      }),
    });
    if (!res.ok) {
      mark(false, `bot received "${text}"`, `HTTP ${res.status}`);
      continue;
    }
    // The reply is written once the turn finishes (after the webhook has answered).
    const until = Date.now() + 30_000;
    let n = before;
    while (Date.now() < until && (n = await count()) <= before) await new Promise((r) => setTimeout(r, 500));
    mark(n > before, `bot answered "${text}"`);
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) mark(false, "background tick", "CRON_SECRET is not set");
  else {
    const res = await fetch(`${base}/api/cron/tick`, { headers: { Authorization: `Bearer ${cronSecret}` } });
    mark(res.status === 200, "background tick runs", `HTTP ${res.status}`);
  }
  process.exit(failed ? 1 : 0);
}

main().catch((e: unknown) => {
  console.log(`✗ ${e instanceof Error ? e.message.replace(/(bot)\d+:[\w-]+/g, "$1…") : "failed"}`);
  process.exit(1);
});
