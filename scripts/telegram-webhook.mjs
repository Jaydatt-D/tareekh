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
  // The menu and the description, in English and (for Hindi phones) Hindi.
  const menus = {
    "": [
      { command: "start", description: "Start again" },
      { command: "language", description: "Choose your language (10 Indian languages)" },
      { command: "history", description: "Your earlier cases" },
      { command: "link", description: "Continue in the Tareekh app" },
      { command: "unlink", description: "Disconnect the app" },
    ],
    hi: [
      { command: "start", description: "फिर से शुरू करें" },
      { command: "language", description: "भाषा चुनें (10 भारतीय भाषाएँ)" },
      { command: "history", description: "आपके पिछले केस" },
      { command: "link", description: "Tareekh ऐप में जारी रखें" },
      { command: "unlink", description: "ऐप से जुड़ाव हटाएँ" },
    ],
  };
  const about = {
    "": "Tareekh explains your court case in your language: the next date, what happened, and what to do. Say or type the party names, or send the CNR or a photo of a court paper. Speaks 10 Indian languages.",
    hi: "तारीख़ आपके कोर्ट केस को आपकी भाषा में समझाता है: अगली तारीख़, क्या हुआ और क्या करना है। पक्षों के नाम बोलिए या लिखिए, या CNR या कोर्ट के कागज़ की फ़ोटो भेजिए। 10 भारतीय भाषाएँ बोलता है।",
  };
  for (const [language_code, commands] of Object.entries(menus)) {
    await call("setMyCommands", { commands, ...(language_code ? { language_code } : {}) });
    await call("setMyDescription", { description: about[language_code], ...(language_code ? { language_code } : {}) });
  }
  await call("setMyShortDescription", { short_description: "Your court date, explained in your language · आपकी तारीख़, आपकी भाषा में" });
}
const info = await call("getWebhookInfo");
console.log(`Webhook: ${info.url || "(none)"}; pending: ${info.pending_update_count}${info.last_error_message ? `; last error: ${info.last_error_message}` : ""}`);
