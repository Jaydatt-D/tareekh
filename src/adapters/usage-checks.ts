// Live usage checks for the console's API usage page: each asks one service
// how much of its key is used and left. Every check answers within 5 s, never
// throws, and never puts a key in what it returns. Services with no usage API
// (Sarvam, Wispr, Bhashini, Anthropic) point to their dashboard instead.

import fs from "node:fs";
import path from "node:path";
import { config } from "@/platform/config";
import { store } from "@/platform/db";

export type LiveCheck = { status: "ok" | "low" | "not_set" | "not_used" | "no_api" | "error"; headline: string; lines: string[]; dashboardUrl: string };

const TIMEOUT_MS = 5_000;
/** Supabase's free plan: 500 MB of database. */
const DB_LIMIT_BYTES = 500 * 1024 * 1024;

export const DASHBOARDS = {
  sarvam: "https://dashboard.sarvam.ai",
  elevenlabs: "https://elevenlabs.io/app/subscription",
  openrouter: "https://openrouter.ai/settings/credits",
  twilio: "https://console.twilio.com/us1/billing/manage-billing/billing-overview",
  telegram: "https://t.me/BotFather",
  database: "https://supabase.com/dashboard/project/_/settings/billing/usage",
  firecrawl: "https://www.firecrawl.dev/app/usage",
  anthropic: "https://console.anthropic.com/settings/usage",
  wispr: "https://wisprflow.ai",
  bhashini: "https://bhashini.gov.in/ulca",
} as const;

/** GET a JSON answer, giving up after 5 s even if the service never answers. */
async function getJson(url: string, headers: Record<string, string>): Promise<{ status: number; body: unknown }> {
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctrl.abort();
      reject(new Error("No answer within 5 s"));
    }, TIMEOUT_MS);
  });
  try {
    const res = await Promise.race([fetch(url, { headers, signal: ctrl.signal, cache: "no-store" }), timeout]);
    const body = await Promise.race([res.json().catch(() => null), timeout]);
    return { status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}

async function guarded(dashboardUrl: string, run: () => Promise<LiveCheck>): Promise<LiveCheck> {
  try {
    return await run();
  } catch (err) {
    const message = err instanceof Error && err.message === "No answer within 5 s" ? err.message : "Couldn't reach it";
    return { status: "error", headline: message, lines: [], dashboardUrl };
  }
}

const notSet = (key: string, dashboardUrl: string): LiveCheck => ({ status: "not_set", headline: `${key} is not set`, lines: [], dashboardUrl });
const httpError = (name: string, status: number, dashboardUrl: string): LiveCheck => ({
  status: "error",
  headline: status === 401 || status === 403 ? `${name} refused the key (HTTP ${status})` : `${name} answered HTTP ${status}`,
  lines: [],
  dashboardUrl,
});
const money = (n: number) => `$${n.toFixed(2)}`;
const count = (n: number) => n.toLocaleString("en-IN");
const share = (left: number, total: number) => (total > 0 ? left / total : 1);

export function openrouterCheck(): Promise<LiveCheck> {
  const url = DASHBOARDS.openrouter;
  return guarded(url, async () => {
    const key = config.openrouter.apiKey;
    if (!key) return notSet("OPENROUTER_API_KEY", url);
    const { status, body } = await getJson("https://openrouter.ai/api/v1/key", { Authorization: `Bearer ${key}` });
    if (status !== 200) return httpError("OpenRouter", status, url);
    const d = ((body as { data?: Record<string, unknown> })?.data ?? {}) as { usage?: number; limit?: number | null; limit_remaining?: number | null; is_free_tier?: boolean };
    const used = Number(d.usage ?? 0);
    const limit = typeof d.limit === "number" ? d.limit : null;
    const left = typeof d.limit_remaining === "number" ? d.limit_remaining : null;
    const lines = [
      `Used: ${money(used)}`,
      left !== null && limit !== null ? `Left: ${money(left)} of ${money(limit)}` : "No spending limit on this key",
      d.is_free_tier ? "Free tier: free models only, with a daily request limit" : "Paid credits",
    ];
    const low = left !== null && limit !== null && share(left, limit) < 0.1;
    return { status: low ? "low" : "ok", headline: left !== null ? `${money(left)} left` : `${money(used)} used`, lines, dashboardUrl: url };
  });
}

export function elevenlabsCheck(): Promise<LiveCheck> {
  const url = DASHBOARDS.elevenlabs;
  return guarded(url, async () => {
    const key = config.elevenlabs.apiKey;
    if (!key) return notSet("ELEVENLABS_API_KEY", url);
    const { status, body } = await getJson("https://api.elevenlabs.io/v1/user/subscription", { "xi-api-key": key });
    if (status === 401 && (body as { detail?: { status?: string } })?.detail?.status === "missing_permissions") {
      return { status: "error", headline: "Turn on the key's User → Read permission to see usage", lines: ["ElevenLabs → Developers → API keys → edit the key"], dashboardUrl: url };
    }
    if (status !== 200) return httpError("ElevenLabs", status, url);
    const d = body as { tier?: string; character_count?: number; character_limit?: number; next_character_count_reset_unix?: number };
    const limit = Number(d.character_limit ?? 0);
    const left = Math.max(0, limit - Number(d.character_count ?? 0));
    const lines = [`${count(left)} characters left of ${count(limit)}`, `Plan: ${d.tier ?? "unknown"}`];
    if (d.next_character_count_reset_unix) lines.push(`Resets on ${new Date(d.next_character_count_reset_unix * 1000).toISOString().slice(0, 10)}`);
    return { status: share(left, limit) < 0.1 ? "low" : "ok", headline: `${count(left)} characters left`, lines, dashboardUrl: url };
  });
}

export function twilioCheck(): Promise<LiveCheck> {
  const url = DASHBOARDS.twilio;
  return guarded(url, async () => {
    const sid = config.twilio.accountSid;
    const token = config.twilio.authToken;
    if (!sid || !token) return notSet("TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN", url);
    const auth = Buffer.from(`${sid}:${token}`).toString("base64");
    const { status, body } = await getJson(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Balance.json`, { Authorization: `Basic ${auth}` });
    if (status !== 200) return httpError("Twilio", status, url);
    const d = body as { balance?: string; currency?: string };
    const balance = Number(d.balance ?? 0);
    const lines = ["Pays for WhatsApp messages and phone calls"];
    return { status: balance < 1 ? "low" : "ok", headline: `${balance.toFixed(2)} ${d.currency ?? ""} left`.trim(), lines, dashboardUrl: url };
  });
}

export function firecrawlCheck(): Promise<LiveCheck> {
  const url = DASHBOARDS.firecrawl;
  return guarded(url, async () => {
    const key = config.courts.firecrawlApiKey;
    if (!key) return notSet("FIRECRAWL_API_KEY", url);
    const { status, body } = await getJson("https://api.firecrawl.dev/v1/team/credit-usage", { Authorization: `Bearer ${key}` });
    if (status !== 200) return httpError("Firecrawl", status, url);
    const d = ((body as { data?: Record<string, unknown> })?.data ?? {}) as { remaining_credits?: number; plan_credits?: number };
    const left = Number(d.remaining_credits ?? 0);
    const plan = typeof d.plan_credits === "number" ? d.plan_credits : undefined;
    const lines = plan ? [`${count(left)} of ${count(plan)} credits left this period`] : [];
    const low = plan ? share(left, plan) < 0.1 : left <= 0;
    return { status: low ? "low" : "ok", headline: `${count(left)} credits left`, lines, dashboardUrl: url };
  });
}

export function telegramCheck(): Promise<LiveCheck> {
  const url = DASHBOARDS.telegram;
  return guarded(url, async () => {
    const token = config.telegram.botToken;
    if (!token) return notSet("TELEGRAM_BOT_TOKEN", url);
    const { status, body } = await getJson(`https://api.telegram.org/bot${token}/getWebhookInfo`, {});
    if (status !== 200) return httpError("Telegram", status, url);
    const r = ((body as { result?: Record<string, unknown> })?.result ?? {}) as { url?: string; pending_update_count?: number; last_error_message?: string; last_error_date?: number };
    if (!r.url) return { status: "error", headline: "No webhook: the bot gets no messages", lines: ["Run npm run telegram:webhook"], dashboardUrl: url };
    const lines = [`Messages go to ${new URL(r.url).host}`, `Waiting to be delivered: ${r.pending_update_count ?? 0}`];
    lines.push(r.last_error_message ? `Last delivery error: ${r.last_error_message}${r.last_error_date ? ` (${new Date(r.last_error_date * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC)` : ""}` : "No delivery errors");
    return { status: "ok", headline: "Free: no usage limit", lines, dashboardUrl: url };
  });
}

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export function databaseCheck(): Promise<LiveCheck> {
  const url = DASHBOARDS.database;
  return guarded(url, async () => {
    const db = await store();
    if (db.kind === "sqlite") {
      const file = path.resolve(config.dataDir, "tareekh.db");
      if (config.db.url || !fs.existsSync(file)) return { status: "ok", headline: "Local database (in memory)", lines: [], dashboardUrl: url };
      return { status: "ok", headline: `${size(fs.statSync(file).size)} (local file)`, lines: [], dashboardUrl: url };
    }
    const total = Number((await db.get<{ bytes: unknown }>("SELECT pg_database_size(current_database()) AS bytes"))?.bytes ?? 0);
    const tables = await db.all<{ name: unknown; bytes: unknown }>(
      "SELECT relname AS name, pg_total_relation_size(relid) AS bytes FROM pg_catalog.pg_statio_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 5",
    );
    const used = share(total, DB_LIMIT_BYTES);
    return {
      status: used > 0.8 ? "low" : "ok",
      headline: `${size(total)} of 500 MB (${Math.round(used * 100)}%)`,
      lines: tables.map((t) => `${String(t.name)}: ${size(Number(t.bytes ?? 0))}`),
      dashboardUrl: url,
    };
  });
}

/** Services whose usage is only on their own dashboard. */
export function dashboardOnly(key: string, configured: boolean, dashboardUrl: string): Promise<LiveCheck> {
  return Promise.resolve(
    configured
      ? { status: "no_api", headline: "Usage is only shown on its dashboard", lines: [], dashboardUrl }
      : notSet(key, dashboardUrl),
  );
}
