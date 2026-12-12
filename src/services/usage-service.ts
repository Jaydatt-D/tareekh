// The console's API usage page: for each paid service, what it says is left
// (asked live, kept for a minute) beside the calls we counted today and this
// week. Nothing in the report ever carries a key: every configured secret is
// scrubbed from it before it leaves.

import {
  DASHBOARDS,
  dashboardOnly,
  databaseCheck,
  elevenlabsCheck,
  firecrawlCheck,
  telegramCheck,
  twilioCheck,
  type LiveCheck,
} from "@/adapters/usage-checks";
import { bhashiniConfigured } from "@/adapters/speech/bhashini";
import { config } from "@/platform/config";
import { usage, type UsageRow } from "@/platform/repositories/usage";

export type Totals = { calls: number; failures: number; units: number };
export type ServiceUsage = { id: string; name: string; what: string; live: LiveCheck; today: Totals; week: Totals; quota: boolean; lastError?: string; providers: string[] };
export type UsageReport = { checkedAt: string; services: ServiceUsage[] };

/** optional: a backup the app works without; with no key it is "not used", not missing. */
type Service = { id: string; name: string; what: string; providers: string[]; check: () => Promise<LiveCheck>; optional?: string };

/** In page order: the voice services first, then messaging and storage. */
const SERVICES: Service[] = [
  { id: "sarvam", name: "Sarvam", what: "Hears and speaks Indian languages", providers: ["sarvam"], check: () => dashboardOnly("SARVAM_API_KEY", Boolean(config.sarvam.apiKey), DASHBOARDS.sarvam) },
  { id: "elevenlabs", name: "ElevenLabs", what: "Backup voice and hearing", providers: ["elevenlabs"], check: elevenlabsCheck },
  { id: "cloudflare", name: "Cloudflare Workers AI", what: "Reads photos of court papers and understands loose speech (free models, 10,000 Neurons a day)", providers: ["cloudflare"], check: () => dashboardOnly("CLOUDFLARE_API_TOKEN", config.cloudflare.configured, DASHBOARDS.cloudflare) },
  { id: "twilio", name: "Twilio", what: "WhatsApp messages and phone calls", providers: ["twilio-whatsapp", "twilio-voice"], check: twilioCheck },
  { id: "telegram", name: "Telegram", what: "The Telegram bot", providers: ["telegram"], check: telegramCheck },
  { id: "database", name: "Supabase", what: "Database: cases, reminders, conversations", providers: [], check: databaseCheck },
  { id: "ecourtsindia", name: "eCourtsIndia", what: "Looks up cases by CNR or party name, and reads orders", providers: ["ecourtsindia"], check: () => dashboardOnly("ECOURTSINDIA_API_KEY", Boolean(config.courts.ecourtsIndiaKey), DASHBOARDS.ecourtsindia), optional: "ECOURTSINDIA_API_KEY" },
  { id: "firecrawl", name: "Firecrawl", what: "Looks up cases on eCourts by CNR", providers: ["firecrawl"], check: firecrawlCheck, optional: "FIRECRAWL_API_KEY" },
  { id: "groq", name: "Groq", what: "Backup understanding: fast free open models, after Cloudflare", providers: ["groq"], check: () => dashboardOnly("GROQ_API_KEY", config.groq.configured, DASHBOARDS.groq), optional: "GROQ_API_KEY" },
  { id: "gemini", name: "Gemini (Google AI Studio)", what: "Backup understanding and photos, on the free tier", providers: ["gemini"], check: () => dashboardOnly("GEMINI_API_KEY", config.gemini.configured, DASHBOARDS.gemini), optional: "GEMINI_API_KEY" },
  { id: "openrouter", name: "OpenRouter", what: "Backup understanding on free models only (a few dozen requests a day without credit)", providers: ["openrouter"], check: () => dashboardOnly("OPENROUTER_API_KEY", config.openrouter.configured, DASHBOARDS.openrouter), optional: "OPENROUTER_API_KEY" },
  { id: "anthropic", name: "Anthropic", what: "Backup understanding", providers: ["anthropic"], check: () => dashboardOnly("ANTHROPIC_API_KEY", Boolean(config.anthropic.apiKey), DASHBOARDS.anthropic), optional: "ANTHROPIC_API_KEY" },
  { id: "wispr", name: "Wispr Flow", what: "Backup hearing", providers: ["wispr"], check: () => dashboardOnly("WISPR_API_KEY", Boolean(config.wispr.apiKey), DASHBOARDS.wispr), optional: "WISPR_API_KEY" },
  { id: "bhashini", name: "Bhashini", what: "Government voice service (backup)", providers: ["bhashini"], check: () => dashboardOnly("BHASHINI_API_KEY", bhashiniConfigured(), DASHBOARDS.bhashini), optional: "BHASHINI_API_KEY" },
];

// Out of credit or over a free allowance: 402, 429 ("used up your daily free
// allocation", Cloudflare 4006), "insufficient", "quota", "no credits".
const QUOTA = /\b(402|429|4006)\b|insufficient|quota|credit|exceeded|allocation|rate.?limit|too many requests/i;
const LIVE_MS = 60_000;
let cached: { at: number; checks: LiveCheck[] } | undefined;

function totals(rows: UsageRow[], providers: string[]): Totals & { lastError?: string; lastErrorAt?: string } {
  const out: Totals & { lastError?: string; lastErrorAt?: string } = { calls: 0, failures: 0, units: 0 };
  for (const r of rows) {
    if (!providers.includes(r.provider)) continue;
    out.calls += r.calls;
    out.failures += r.failures;
    out.units += r.units;
    if (r.lastError && (!out.lastErrorAt || (r.lastErrorAt ?? "") > out.lastErrorAt)) {
      out.lastError = r.lastError;
      out.lastErrorAt = r.lastErrorAt;
    }
  }
  return out;
}

function secrets(): string[] {
  const values = [
    config.sarvam.apiKey,
    config.elevenlabs.apiKey,
    config.cloudflare.apiToken,
    config.anthropic.apiKey,
    ...config.groq.apiKeys,
    ...config.gemini.apiKeys,
    ...config.openrouter.apiKeys,
    ...config.sarvam.apiKeys,
    ...config.cloudflare.accounts.map((a) => a.apiToken),
    config.wispr.apiKey,
    config.bhashini.apiKey,
    config.bhashini.userId,
    config.twilio.accountSid,
    config.twilio.authToken,
    config.telegram.botToken,
    config.telegram.webhookSecret,
    ...config.courts.firecrawlApiKeys,
    ...config.courts.ecourtsIndiaKeys,
    config.courts.ecourtsApiKey,
    config.cron.secret,
    config.consolePassword,
    config.db.url,
  ];
  return values.filter((v): v is string => typeof v === "string" && v.length >= 6);
}

/** Every configured secret value taken out of the report. */
function scrub<T>(report: T): T {
  let text = JSON.stringify(report);
  for (const value of secrets()) text = text.split(JSON.stringify(value).slice(1, -1)).join("[key]");
  return JSON.parse(text) as T;
}

const CHECK_MS = 5_000;

/** Each check gets 5 seconds; one that hangs (a paused database) says so instead of holding the page. */
function withinTime<T>(p: Promise<T>, id: string | null): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (id === null) return reject(new Error("timeout"));
      const dashboardUrl = (DASHBOARDS as Record<string, string>)[id] ?? "";
      resolve({ status: "error", headline: "Didn't answer within 5 seconds: can't reach it right now", lines: [], dashboardUrl } as T);
    }, CHECK_MS);
    p.then(
      (v) => (clearTimeout(timer), resolve(v)),
      (e: unknown) => (clearTimeout(timer), reject(e)),
    );
  });
}

export async function usageReport({ fresh = false }: { fresh?: boolean } = {}): Promise<UsageReport> {
  const now = Date.now();
  if (fresh || !cached || now - cached.at > LIVE_MS) {
    cached = { at: now, checks: await Promise.all(SERVICES.map((s) => withinTime(s.check(), s.id))) };
  }
  const checks = cached.checks;
  // The counts live in the database too: if it doesn't answer, show zeros.
  const [today, week] = await Promise.all([1, 7].map((days) => withinTime(usage.summary(days), null).catch(() => null))).then((r) => r.map((x) => x ?? []));
  const services = SERVICES.map((s, i): ServiceUsage => {
    const t = totals(today, s.providers);
    const live: LiveCheck =
      s.optional && checks[i].status === "not_set"
        ? { status: "not_used", headline: "Not used: an optional backup", lines: [`Add ${s.optional} to turn it on`], dashboardUrl: checks[i].dashboardUrl }
        : checks[i];
    const w = totals(week, s.providers);
    return {
      id: s.id,
      name: s.name,
      what: s.what,
      providers: s.providers,
      live,
      today: { calls: t.calls, failures: t.failures, units: t.units },
      week: { calls: w.calls, failures: w.failures, units: w.units },
      quota: Boolean(w.lastError && QUOTA.test(w.lastError)),
      ...(w.lastError ? { lastError: w.lastError } : {}),
    };
  });
  return scrub({ checkedAt: new Date(cached.at).toISOString(), services });
}

/** From the last live check, if any (never starts one): the services whose credits are running low. */
export function lastUsageLow(): { id: string; name: string; headline: string }[] {
  if (!cached) return [];
  const checks = cached.checks;
  return SERVICES.flatMap((s, i) => (checks[i]?.status === "low" ? [{ id: s.id, name: s.name, headline: checks[i].headline }] : []));
}

/** From the last live check, if any (never starts one): how many keys are low, out of credit or failing. */
export function lastUsageWarnings(): number {
  if (!cached) return 0;
  return cached.checks.filter((c) => c.status === "low" || c.status === "error").length;
}

/** Calls per service per UTC day over the last `days` days (oldest first), for the usage charts. */
export async function usageByDay(days: number): Promise<{ day: string; values: Record<string, number>; failed: number }[]> {
  const rows = await usage.byDay(days).catch(() => []);
  const out: { day: string; values: Record<string, number>; failed: number }[] = [];
  const now = Date.now();
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(now - i * 86_400_000).toISOString().slice(0, 10);
    const values: Record<string, number> = {};
    let failed = 0;
    for (const r of rows.filter((x) => x.day === day)) {
      const svc = SERVICES.find((s) => s.providers.includes(r.provider));
      const key = svc?.id ?? "other";
      values[key] = (values[key] ?? 0) + r.calls;
      failed += r.failures;
    }
    out.push({ day, values, failed });
  }
  return out;
}
