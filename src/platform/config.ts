// Environment configuration, validated once and read everywhere through
// `config`. Every external service is optional: Tareekh starts and runs its
// full voice flow without any key, and each capability reports whether its
// key is set so the UI can show "key not set" instead of failing.
//
// Values copied unchanged from .env.example (placeholders) count as "not set".

import crypto from "node:crypto";
import { z } from "zod";

const PLACEHOLDER = /^(your-|ACx{8,}|\+10000000000$|changeme$|xxx)/i;

function clean(value: string | undefined): string | undefined {
  const v = value?.trim();
  if (!v || PLACEHOLDER.test(v)) return undefined;
  return v;
}

const intFrom = (fallback: number, min: number, max: number) =>
  z
    .string()
    .optional()
    .transform((v) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : fallback;
    });

const optional = z.string().optional();

/** SARVAM_API_KEY, then SARVAM_API_KEY_2 … _20: every Sarvam key, tried in this order. */
const SARVAM_KEY_VARS = ["SARVAM_API_KEY", ...Array.from({ length: 19 }, (_, i) => `SARVAM_API_KEY_${i + 2}`)];
const FIRECRAWL_KEY_VARS = ["FIRECRAWL_API_KEY", ...Array.from({ length: 19 }, (_, i) => `FIRECRAWL_API_KEY_${i + 2}`)];

/** GROQ_API_KEY, then GROQ_API_KEY_2 … _20 (and the same for Gemini and OpenRouter). */
const keyVars = (base: string) => [base, ...Array.from({ length: 19 }, (_, i) => `${base}_${i + 2}`)];
const GROQ_KEY_VARS = keyVars("GROQ_API_KEY");
const GEMINI_KEY_VARS = keyVars("GEMINI_API_KEY");
const OPENROUTER_KEY_VARS = keyVars("OPENROUTER_API_KEY");
const ECOURTSINDIA_KEY_VARS = keyVars("ECOURTSINDIA_API_KEY");

/** Extra Cloudflare accounts: CLOUDFLARE_ACCOUNT_ID_2 / CLOUDFLARE_API_TOKEN_2 … _20. */
const CLOUDFLARE_EXTRA = Array.from({ length: 19 }, (_, i) => i + 2);

const Schema = z.object({
  NODE_ENV: z.string().optional().default("development"),
  PUBLIC_BASE_URL: z.string().optional().default("http://localhost:3000"),
  DATA_DIR: z.string().optional().default("./data"),
  /** postgres://… to use Postgres (several servers); unset = SQLite in DATA_DIR. */
  DATABASE_URL: optional,
  /** Supabase root CA: a path (default certs/supabase-ca.crt) or the certificate text itself. */
  DATABASE_CA_CERT: optional,
  DB_POOL_SIZE: intFrom(10, 1, 100),
  /** web = serve requests only; worker = background loops only; all = both (single container). */
  TAREEKH_ROLE: z.enum(["all", "web", "worker"]).optional().default("all"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).optional().default("info"),
  LOG_FORMAT: z.enum(["json", "pretty"]).optional(),
  CONSOLE_PASSWORD: optional,

  WISPR_API_KEY: optional,
  WISPR_API_URL: z.string().optional().default("https://platform-api.wisprflow.ai/api/v1/dash"),

  ELEVENLABS_API_KEY: optional,
  ELEVENLABS_VOICE_ID: z.string().optional().default("21m00Tcm4TlvDq8ikWAM"),
  ELEVENLABS_TTS_MODEL: z.string().optional().default("eleven_multilingual_v2"),
  ELEVENLABS_STT_MODEL: z.string().optional().default("scribe_v1"),

  // One key, or several separated by commas; SARVAM_API_KEY_2 … _20 add more.
  SARVAM_API_KEY: optional,
  // SARVAM_API_KEY_2 … _20, added below.
  SARVAM_STT_MODEL: z.string().optional().default("saaras:v4"),
  SARVAM_TTS_MODEL: z.string().optional().default("bulbul:v3"),
  SARVAM_TTS_SPEAKER: z.string().optional().default("shubh"),

  BHASHINI_USER_ID: optional,
  BHASHINI_API_KEY: optional,
  BHASHINI_PIPELINE_ID: z.string().optional().default("64392f96daac500b55c543cd"),
  BHASHINI_TTS_GENDER: z.enum(["female", "male"]).optional().default("female"),

  CLOUDFLARE_ACCOUNT_ID: optional,
  // More accounts, each with its own free daily allowance: CLOUDFLARE_ACCOUNT_ID_2
  // with CLOUDFLARE_API_TOKEN_2, … up to _20, added below.
  /** API token with Account > Workers AI > Read. */
  CLOUDFLARE_API_TOKEN: optional,
  /**
   * Workers AI models, tried in order. For photos each must read images, and
   * none may be a thinking model: thinking is slow, and is turned off anyway.
   */
  // Gemma 4 is listed twice on purpose: about one photo in ten took 29 s, so a
  // second request starts if the first is silent after a third of the time
  // limit, and the first answer wins. It costs Neurons only when one is slow.
  CLOUDFLARE_AI_MODELS: z.string().optional().default("@cf/google/gemma-4-26b-a4b-it,@cf/google/gemma-4-26b-a4b-it"),
  /**
   * Jobs they may do: photo, understand, explain. Understanding is on, so loose
   * speech works; rules still decide exact things (CNRs, numbers, yes/no).
   * Explain stays off: a free model once said the wrong side would be paid.
   */
  CLOUDFLARE_AI_USE: z.string().optional().default("photo,understand"),

  // More free model rungs, behind Cloudflare and ahead of Claude and the
  // rules (adapters/llm/hosted.ts). Each takes several keys (_2 … _20); a
  // refused key is skipped and the same request goes to the next. Models are
  // tried in order, and the next starts if one is silent after a third of the
  // time limit. *_AI_USE: the jobs each may do (photo, understand, explain).
  /** Groq: open models on very fast hardware. https://console.groq.com/keys */
  GROQ_MODELS: z.string().optional().default("openai/gpt-oss-120b,openai/gpt-oss-20b"),
  GROQ_AI_USE: z.string().optional().default("understand"),
  /** Google AI Studio (Gemini), through its OpenAI-compatible endpoint. https://aistudio.google.com/apikey */
  GEMINI_MODELS: z.string().optional().default("gemini-flash-latest,gemini-flash-lite-latest"),
  GEMINI_AI_USE: z.string().optional().default("photo,understand"),
  /** OpenRouter's free models only (openrouter/free picks one); paid models are never named. https://openrouter.ai/keys */
  OPENROUTER_MODELS: z.string().optional().default("openrouter/free,openrouter/free"),
  OPENROUTER_AI_USE: z.string().optional().default("understand"),

  ANTHROPIC_API_KEY: optional,
  ANTHROPIC_MODEL: z.string().optional().default("claude-opus-5-5"),

  TWILIO_ACCOUNT_SID: optional,
  TWILIO_AUTH_TOKEN: optional,
  TWILIO_WHATSAPP_FROM: optional,
  TWILIO_VOICE_FROM: optional,
  TWILIO_VALIDATE_SIGNATURE: z.string().optional().default("true"),

  /** From @BotFather. Turns on the Telegram bot. */
  TELEGRAM_BOT_TOKEN: optional,
  /** Checked on every webhook call. Derived from the bot token when not set. */
  TELEGRAM_WEBHOOK_SECRET: optional,

  ECOURTS_API_URL: optional,
  ECOURTS_API_KEY: optional,
  FIRECRAWL_API_KEY: optional,
  /** eCourtsIndia partner API (eci_live_…): case by CNR, search by party name, order text. */
  ECOURTSINDIA_API_KEY: optional,
  ECOURTSINDIA_API_URL: z.string().optional().default("https://webapi.ecourtsindia.com"),
  /** How long a live court record is reused before asking the source again. */
  COURT_CACHE_HOURS: intFrom(6, 0, 168),

  STT_ORDER: z.string().optional().default("wispr,sarvam,bhashini,elevenlabs"),
  TTS_ORDER: z.string().optional().default("sarvam,bhashini,elevenlabs"),

  // How long a waiting person is kept waiting. Listening and speaking together
  // must stay under the 15 s Twilio allows a phone-call webhook.
  STT_HEDGE_MS: intFrom(2_500, 200, 60_000),
  STT_DEADLINE_MS: intFrom(6_500, 500, 60_000),
  TTS_HEDGE_MS: intFrom(4_500, 200, 60_000),
  TTS_DEADLINE_MS: intFrom(7_500, 500, 60_000),

  REMINDER_DAYS_BEFORE: intFrom(2, 0, 14),
  REMINDER_HOUR_IST: intFrom(8, 0, 23),
  REMINDER_DAY_OF: z.string().optional().default("true"),
  STATS_MIN_CASES: intFrom(5, 2, 1000),
  REMINDER_DAY_OF_HOUR_IST: intFrom(7, 0, 23),
  /** Case Watch on a timer. Off: it runs only from the console's "Run Case Watch now". */
  CASE_WATCH_AUTO: z.string().optional().default("false"),
  WATCH_INTERVAL_MINUTES: intFrom(360, 1, 10_080),
  OUTBOX_INTERVAL_SECONDS: intFrom(60, 5, 3_600),

  /** Leftovers (one-off voice clips, photo readings, sent messages) go after this many minutes. */
  CLEANUP_AFTER_MINUTES: intFrom(15, 1, 10_080),
  /** Conversations (turns and chat memory) go after this many hours of silence. */
  CONVERSATION_KEEP_HOURS: intFrom(24, 1, 8_760),
  /** when_spoken: a voice reply only to a voice note. */
  TELEGRAM_VOICE_REPLIES: z.enum(["when_spoken", "always", "never"]).optional().default("when_spoken"),
  /** when_spoken: a spoken reply only to the mic; typed turns get a Listen button. */
  WEB_VOICE_REPLIES: z.enum(["when_spoken", "always"]).optional().default("when_spoken"),
  /** Bearer secret for /api/cron/tick (Supabase pg_cron and Vercel Cron). */
  CRON_SECRET: optional,
  /** The bot's @username, for t.me links; asked from Telegram when not set. */
  TELEGRAM_BOT_USERNAME: optional,
  ...Object.fromEntries(SARVAM_KEY_VARS.slice(1).map((k) => [k, optional])),
  ...Object.fromEntries(FIRECRAWL_KEY_VARS.slice(1).map((k) => [k, optional])),
  ...Object.fromEntries([...GROQ_KEY_VARS, ...GEMINI_KEY_VARS, ...OPENROUTER_KEY_VARS, ...ECOURTSINDIA_KEY_VARS.slice(1)].map((k) => [k, optional])),
  ...Object.fromEntries(CLOUDFLARE_EXTRA.flatMap((n) => [[`CLOUDFLARE_ACCOUNT_ID_${n}`, optional], [`CLOUDFLARE_API_TOKEN_${n}`, optional]])),
});

type Env = z.infer<typeof Schema>;

let cached: Env | null = null;

function load(): Env {
  if (cached) return cached;
  const raw: Record<string, string | undefined> = {};
  for (const key of Object.keys(Schema.shape)) raw[key] = clean(process.env[key]);
  // A malformed value must never stop the app from starting, and must not
  // throw away the good ones: only the bad settings fall back to their
  // defaults (a typo in LOG_LEVEL must not drop DATABASE_URL).
  let parsed = Schema.safeParse(raw);
  if (!parsed.success) {
    const bad = [...new Set(parsed.error.issues.map((i) => String(i.path[0])))].filter((k) => k in raw);
    for (const key of bad) delete raw[key];
    // Names only, never values: they can hold keys and passwords.
    console.warn(`[config] invalid value for ${bad.join(", ")}; using the default instead`);
    parsed = Schema.safeParse(raw);
  }
  cached = parsed.success ? parsed.data : Schema.parse({});
  return cached;
}

/** Re-read the environment (used by tests). */
export function reloadConfig(): void {
  cached = null;
}

const list = (v: string) =>
  v
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

/** Every key of a hosted model service, in order, without repeats; its models; the jobs it may do. */
function hosted(vars: string[], models: "GROQ_MODELS" | "GEMINI_MODELS" | "OPENROUTER_MODELS", use: "GROQ_AI_USE" | "GEMINI_AI_USE" | "OPENROUTER_AI_USE") {
  return {
    get apiKeys(): string[] {
      const c = load() as unknown as Record<string, string | undefined>;
      return [...new Set(vars.flatMap((k) => (c[k] ?? "").split(/[\s,]+/)).map((k) => k.trim()).filter(Boolean))];
    },
    get configured(): boolean {
      return this.apiKeys.length > 0;
    },
    get models(): string[] {
      return list(load()[models]);
    },
    get use(): string[] {
      return list(load()[use]);
    },
  };
}

export const config = {
  get env() {
    return load().NODE_ENV;
  },
  get isProd() {
    return load().NODE_ENV === "production";
  },
  db: {
    get url() {
      return load().DATABASE_URL;
    },
    get poolSize() {
      return load().DB_POOL_SIZE;
    },
    get caCert() {
      return load().DATABASE_CA_CERT;
    },
  },
  get role() {
    return load().TAREEKH_ROLE;
  },
  get publicBaseUrl() {
    return load().PUBLIC_BASE_URL.replace(/\/+$/, "");
  },
  get dataDir() {
    return load().DATA_DIR;
  },
  get logLevel() {
    return load().LOG_LEVEL;
  },
  get logFormat(): "json" | "pretty" {
    return load().LOG_FORMAT ?? (load().NODE_ENV === "production" ? "json" : "pretty");
  },
  get consolePassword() {
    return load().CONSOLE_PASSWORD;
  },
  wispr: {
    get apiKey() {
      return load().WISPR_API_KEY;
    },
    get baseUrl() {
      return load().WISPR_API_URL.replace(/\/+$/, "");
    },
  },
  elevenlabs: {
    get apiKey() {
      return load().ELEVENLABS_API_KEY;
    },
    get voiceId() {
      return load().ELEVENLABS_VOICE_ID;
    },
    get ttsModel() {
      return load().ELEVENLABS_TTS_MODEL;
    },
    get sttModel() {
      return load().ELEVENLABS_STT_MODEL;
    },
  },
  sarvam: {
    /** Every Sarvam key, in order, without repeats: tried one after another (adapters/sarvam-keys.ts). */
    get apiKeys(): string[] {
      const c = load();
      const all = SARVAM_KEY_VARS.map((k) => (c as unknown as Record<string, string | undefined>)[k]).flatMap((v) => (v ?? "").split(/[\s,]+/));
      return [...new Set(all.map((k) => k.trim()).filter(Boolean))];
    },
    /** The first key: set means Sarvam is configured. */
    get apiKey(): string | undefined {
      return this.apiKeys[0];
    },
    get sttModel() {
      return load().SARVAM_STT_MODEL;
    },
    get ttsModel() {
      return load().SARVAM_TTS_MODEL;
    },
    get ttsSpeaker() {
      return load().SARVAM_TTS_SPEAKER;
    },
  },
  bhashini: {
    get userId() {
      return load().BHASHINI_USER_ID;
    },
    get apiKey() {
      return load().BHASHINI_API_KEY;
    },
    get pipelineId() {
      return load().BHASHINI_PIPELINE_ID;
    },
    get ttsGender() {
      return load().BHASHINI_TTS_GENDER;
    },
  },
  cloudflare: {
    get accountId() {
      return load().CLOUDFLARE_ACCOUNT_ID;
    },
    get apiToken() {
      return load().CLOUDFLARE_API_TOKEN;
    },
    get configured() {
      return Boolean(load().CLOUDFLARE_ACCOUNT_ID && load().CLOUDFLARE_API_TOKEN);
    },
    /** Every account with its token, in order: tried one after another (llm/cloudflare.ts). */
    get accounts(): { accountId: string; apiToken: string }[] {
      const c = load() as unknown as Record<string, string | undefined>;
      const pairs = [["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"], ...CLOUDFLARE_EXTRA.map((n) => [`CLOUDFLARE_ACCOUNT_ID_${n}`, `CLOUDFLARE_API_TOKEN_${n}`])];
      const out = pairs.flatMap(([a, t]) => (c[a]?.trim() && c[t]?.trim() ? [{ accountId: c[a]!.trim(), apiToken: c[t]!.trim() }] : []));
      return out.filter((p, i) => out.findIndex((q) => q.accountId === p.accountId && q.apiToken === p.apiToken) === i);
    },
    get models() {
      return list(load().CLOUDFLARE_AI_MODELS);
    },
    get use() {
      return list(load().CLOUDFLARE_AI_USE);
    },
  },
  groq: hosted(GROQ_KEY_VARS, "GROQ_MODELS", "GROQ_AI_USE"),
  gemini: hosted(GEMINI_KEY_VARS, "GEMINI_MODELS", "GEMINI_AI_USE"),
  openrouter: hosted(OPENROUTER_KEY_VARS, "OPENROUTER_MODELS", "OPENROUTER_AI_USE"),
  anthropic: {
    get apiKey() {
      return load().ANTHROPIC_API_KEY;
    },
    get model() {
      return load().ANTHROPIC_MODEL;
    },
  },
  twilio: {
    get accountSid() {
      return load().TWILIO_ACCOUNT_SID;
    },
    get authToken() {
      return load().TWILIO_AUTH_TOKEN;
    },
    get whatsappFrom() {
      return load().TWILIO_WHATSAPP_FROM;
    },
    get voiceFrom() {
      return load().TWILIO_VOICE_FROM;
    },
    get validateSignature() {
      return load().TWILIO_VALIDATE_SIGNATURE !== "false";
    },
  },
  telegram: {
    get botToken() {
      return load().TELEGRAM_BOT_TOKEN;
    },
    get botUsername(): string | undefined {
      return load().TELEGRAM_BOT_USERNAME?.replace(/^@/, "") || undefined;
    },
    /** Telegram sends it back in a header on every webhook call: 1-256 of A-Z a-z 0-9 _ -. */
    get webhookSecret(): string | undefined {
      const set = load().TELEGRAM_WEBHOOK_SECRET;
      if (set) return set;
      const token = load().TELEGRAM_BOT_TOKEN;
      return token ? crypto.createHash("sha256").update(`tareekh-webhook:${token}`).digest("hex").slice(0, 48) : undefined;
    },
  },
  courts: {
    get ecourtsApiUrl() {
      return load().ECOURTS_API_URL?.replace(/\/+$/, "");
    },
    get ecourtsApiKey() {
      return load().ECOURTS_API_KEY;
    },
    /** Every Firecrawl key, in order, without repeats: tried one after another (adapters/firecrawl-keys.ts). */
    get firecrawlApiKeys(): string[] {
      const c = load() as unknown as Record<string, string | undefined>;
      const all = FIRECRAWL_KEY_VARS.map((k) => c[k]).flatMap((v) => (v ?? "").split(/[\s,]+/));
      return [...new Set(all.map((k) => k.trim()).filter(Boolean))];
    },
    /** The first key: set means Firecrawl is configured. */
    get firecrawlApiKey(): string | undefined {
      return this.firecrawlApiKeys[0];
    },
    /** ECOURTSINDIA_API_KEY, _2 … _20 (each may also hold several, comma-separated), in order. */
    get ecourtsIndiaKeys(): string[] {
      const c = load() as unknown as Record<string, string | undefined>;
      const all = ECOURTSINDIA_KEY_VARS.map((k) => c[k]).flatMap((v) => (v ?? "").split(/[\s,]+/));
      return [...new Set(all.map((k) => k.trim()).filter(Boolean))];
    },
    /** The first key: set means eCourtsIndia is configured. */
    get ecourtsIndiaKey(): string | undefined {
      return this.ecourtsIndiaKeys[0];
    },
    get ecourtsIndiaUrl() {
      return load().ECOURTSINDIA_API_URL.replace(/\/+$/, "");
    },
    get cacheMs() {
      return load().COURT_CACHE_HOURS * 60 * 60 * 1000;
    },
  },
  ladders: {
    get stt() {
      return list(load().STT_ORDER);
    },
    get tts() {
      return list(load().TTS_ORDER);
    },
  },
  /** Ask the next speech provider after hedgeMs of silence; give up at deadlineMs. */
  patience: {
    get stt() {
      return { hedgeMs: load().STT_HEDGE_MS, deadlineMs: load().STT_DEADLINE_MS };
    },
    get tts() {
      return { hedgeMs: load().TTS_HEDGE_MS, deadlineMs: load().TTS_DEADLINE_MS };
    },
  },
  cleanup: {
    get afterMinutes() {
      return load().CLEANUP_AFTER_MINUTES;
    },
    get conversationHours() {
      return load().CONVERSATION_KEEP_HOURS;
    },
  },
  voiceReplies: {
    get telegram() {
      return load().TELEGRAM_VOICE_REPLIES;
    },
    get web() {
      return load().WEB_VOICE_REPLIES;
    },
  },
  cron: {
    get secret() {
      return load().CRON_SECRET;
    },
  },
  schedule: {
    get reminderDaysBefore() {
      return load().REMINDER_DAYS_BEFORE;
    },
    get reminderHourIst() {
      return load().REMINDER_HOUR_IST;
    },
    /** Finished cases needed before "how long this step usually takes" is said. */
    get statsMinCases() {
      return load().STATS_MIN_CASES;
    },
    get dayOf() {
      return load().REMINDER_DAY_OF !== "false";
    },
    get dayOfHourIst() {
      return load().REMINDER_DAY_OF_HOUR_IST;
    },
    /** Off by default: a refresh can change a case's dates, so a person starts it. */
    get watchAuto() {
      return load().CASE_WATCH_AUTO === "true";
    },
    get watchIntervalMinutes() {
      return load().WATCH_INTERVAL_MINUTES;
    },
    get outboxIntervalSeconds() {
      return load().OUTBOX_INTERVAL_SECONDS;
    },
  },
};

/** Which keys are set. Booleans only: never expose a key value. */
export function keyStatus() {
  const twilio = Boolean(config.twilio.accountSid && config.twilio.authToken);
  return {
    wispr: Boolean(config.wispr.apiKey),
    elevenlabs: Boolean(config.elevenlabs.apiKey),
    sarvam: Boolean(config.sarvam.apiKey),
    bhashini: Boolean(config.bhashini.userId && config.bhashini.apiKey),
    cloudflare: config.cloudflare.configured,
    groq: config.groq.configured,
    gemini: config.gemini.configured,
    openrouter: config.openrouter.configured,
    anthropic: Boolean(config.anthropic.apiKey),
    twilioWhatsapp: twilio && Boolean(config.twilio.whatsappFrom),
    twilioVoice: twilio && Boolean(config.twilio.voiceFrom),
    telegram: Boolean(config.telegram.botToken),
    ecourts: Boolean(config.courts.ecourtsApiUrl),
    firecrawl: Boolean(config.courts.firecrawlApiKey),
    ecourtsIndia: Boolean(config.courts.ecourtsIndiaKey),
    consolePassword: Boolean(config.consolePassword),
  };
}

export type KeyStatus = ReturnType<typeof keyStatus>;
