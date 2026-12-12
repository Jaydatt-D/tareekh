// Wiring: every adapter is registered with the provider registry (so the
// console can show the Resilience Ladder), and exposed through small
// capability facades the services call. Services never import a vendor
// adapter directly.

import crypto from "node:crypto";
import { config } from "@/platform/config";
import { log } from "@/platform/logger";
import { isConfigured, isOpen, registerProvider, runHedged, runLadder, setUsageSink, type LadderResult } from "@/platform/registry";
import type { CaseRecord, Lang, Understanding } from "@/core/domain/types";
import type { AudioInput, CommandPick, CommandPickInput, Conversed, ConverseInput, ExplainOutput, LlmProvider, SpeakInput, NoticeReading, SendResult, SttResult } from "@/ports";
import { toWav16k, wavHasAudio } from "@/adapters/audio/ffmpeg";
import { STT_PROVIDERS } from "@/adapters/stt/providers";
import { TTS_PROVIDERS } from "@/adapters/tts/providers";
import { anthropicLlm } from "@/adapters/llm/anthropic";
import { cloudflareLlm } from "@/adapters/llm/cloudflare";
import { HOSTED_LLMS } from "@/adapters/llm/hosted";
import { embed, embeddingsConfigured } from "@/adapters/llm/embeddings";
import { closestIntent, MEANING_SENTENCES } from "@/core/nlu/meaning";
import { COURT_PROVIDERS } from "@/adapters/courts/providers";
import { ecourtsIndia, type SearchHit } from "@/adapters/courts/ecourtsindia";
import { twilioMessaging } from "@/adapters/messaging/twilio";
import { chatIdOf, telegram, type TelegramButton } from "@/adapters/messaging/telegram";
import { audioStore } from "@/platform/repositories/audio";
import { syncSwitches } from "@/platform/repositories/provider-switches";
import { usage } from "@/platform/repositories/usage";
import { bhashiniConfigured } from "@/adapters/speech/bhashini";
import { clipExpiry } from "@/core/speech/fixed-phrases";


const twilioReady = () => Boolean(config.twilio.accountSid && config.twilio.authToken);

// Every paid call is counted per day for the console's API usage page.
setUsageSink((e) => void usage.count(e).catch((err) => log.debug("usage not counted", { err })));

registerProvider({ id: "wispr", label: "Wispr Flow", capability: "stt", keys: ["WISPR_API_KEY"], configured: () => Boolean(config.wispr.apiKey), docs: "https://api-docs.wisprflow.ai" });
registerProvider({ id: "sarvam", label: "Sarvam Saaras", capability: "stt", keys: ["SARVAM_API_KEY"], configured: () => Boolean(config.sarvam.apiKey), docs: "https://docs.sarvam.ai" });
registerProvider({ id: "bhashini", label: "Bhashini (Govt. of India)", capability: "stt", keys: ["BHASHINI_USER_ID", "BHASHINI_API_KEY"], configured: bhashiniConfigured, docs: "https://bhashini.gitbook.io/bhashini-apis" });
registerProvider({ id: "elevenlabs", label: "ElevenLabs Scribe", capability: "stt", keys: ["ELEVENLABS_API_KEY"], configured: () => Boolean(config.elevenlabs.apiKey), docs: "https://elevenlabs.io/docs" });
registerProvider({ id: "browser", label: "Browser speech recognition", capability: "stt", keys: [], free: true, configured: () => true });

registerProvider({ id: "sarvam", label: "Sarvam Bulbul", capability: "tts", keys: ["SARVAM_API_KEY"], configured: () => Boolean(config.sarvam.apiKey), docs: "https://docs.sarvam.ai" });
registerProvider({ id: "bhashini", label: "Bhashini voices (Govt. of India)", capability: "tts", keys: ["BHASHINI_USER_ID", "BHASHINI_API_KEY"], configured: bhashiniConfigured, docs: "https://bhashini.gitbook.io/bhashini-apis" });
registerProvider({ id: "elevenlabs", label: "ElevenLabs voices", capability: "tts", keys: ["ELEVENLABS_API_KEY"], configured: () => Boolean(config.elevenlabs.apiKey), docs: "https://elevenlabs.io/docs" });
registerProvider({ id: "browser", label: "Browser voice", capability: "tts", keys: [], free: true, configured: () => true });

registerProvider({ id: "cloudflare", label: "Free models (Cloudflare Workers AI)", capability: "llm", keys: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"], configured: () => config.cloudflare.configured, docs: "https://developers.cloudflare.com/workers-ai/" });
for (const h of HOSTED_LLMS) registerProvider({ id: h.provider.id, label: h.label, capability: "llm", keys: [h.keys], configured: () => h.settings().configured, docs: h.docs });
registerProvider({ id: "anthropic", label: `Claude (${config.anthropic.model})`, capability: "llm", keys: ["ANTHROPIC_API_KEY"], configured: () => Boolean(config.anthropic.apiKey), docs: "https://docs.claude.com" });
registerProvider({ id: "meaning", label: "Meaning match (multilingual embeddings)", capability: "llm", keys: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"], configured: embeddingsConfigured, docs: "https://developers.cloudflare.com/workers-ai/models/bge-m3/" });
registerProvider({ id: "rules", label: "Rules + templates (Legal Lexicon)", capability: "llm", keys: [], free: true, configured: () => true });

registerProvider({ id: "ecourtsindia", label: "eCourtsIndia API (CNR, names, orders)", capability: "courts", keys: ["ECOURTSINDIA_API_KEY"], configured: () => ecourtsIndia.configured(), docs: "https://ecourtsindia.gitbook.io/ecourtsindia-docs/" });
registerProvider({ id: "ecourts-http", label: "eCourts partner API", capability: "courts", keys: ["ECOURTS_API_URL"], configured: () => Boolean(config.courts.ecourtsApiUrl) });
registerProvider({ id: "firecrawl", label: "eCourts via Firecrawl (CNR)", capability: "courts", keys: ["FIRECRAWL_API_KEY"], configured: () => Boolean(config.courts.firecrawlApiKey), docs: "https://docs.firecrawl.dev" });
registerProvider({ id: "cache", label: "Last saved copy (SQLite)", capability: "courts", keys: [], free: true, configured: () => true });
registerProvider({ id: "sample", label: "Sample cases (fictional)", capability: "courts", keys: [], free: true, configured: () => true });

registerProvider({ id: "twilio-whatsapp", label: "Twilio WhatsApp", capability: "messaging", keys: ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_WHATSAPP_FROM"], configured: () => twilioReady() && Boolean(config.twilio.whatsappFrom), docs: "https://www.twilio.com/docs/whatsapp" });
registerProvider({ id: "twilio-voice", label: "Twilio voice calls", capability: "messaging", keys: ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_VOICE_FROM"], configured: () => twilioReady() && Boolean(config.twilio.voiceFrom), docs: "https://www.twilio.com/docs/voice" });
registerProvider({ id: "telegram", label: "Telegram bot", capability: "messaging", keys: ["TELEGRAM_BOT_TOKEN"], free: true, configured: () => Boolean(config.telegram.botToken), docs: "https://core.telegram.org/bots/api" });
registerProvider({ id: "outbox", label: "Outbox (simulated delivery)", capability: "messaging", keys: [], free: true, configured: () => true });

export const LADDER_ORDER = {
  get stt() {
    return [...config.ladders.stt.filter((id) => STT_PROVIDERS.some((p) => p.id === id)), "browser"];
  },
  get tts() {
    return [...config.ladders.tts.filter((id) => TTS_PROVIDERS.some((p) => p.id === id)), "browser"];
  },
  llm: ["cloudflare", ...HOSTED_LLMS.map((h) => h.provider.id), "anthropic", "meaning", "rules"],
  courts: ["ecourtsindia", "ecourts-http", "firecrawl", "cache", "sample"],
  // Reminders go on Telegram; WhatsApp and calls (Twilio) are not offered.
  messaging: ["telegram", "outbox"],
};

// ---------------------------------------------------------------------------
// Speech

/** Speech being made right now, so asking twice for the same words makes it once. */
const making = new Map<string, Promise<Spoken | null>>();
type Spoken = { id: string; url: string; provider: string; cached: boolean; ms: number };

export const speech = {
  serverSttAvailable(): boolean {
    return STT_PROVIDERS.some((p) => config.ladders.stt.includes(p.id) && registryConfigured("stt", p.id));
  },
  serverTtsAvailable(): boolean {
    // TTS_ORDER=browser turns paid voices off even when their keys are set.
    return TTS_PROVIDERS.some((p) => config.ladders.tts.includes(p.id) && registryConfigured("tts", p.id));
  },

  async transcribe(audio: { data: Buffer; mimeType: string }, opts: { lang?: Lang; keywords: string[] }): Promise<LadderResult<SttResult> | null> {
    // The web app already sends 16 kHz mono WAV; phone channels need ffmpeg.
    const wav16k = (await toWav16k(audio.data)) ?? (/wav/.test(audio.mimeType) ? audio.data : undefined);
    if (wav16k && !wavHasAudio(wav16k)) return null;
    const input: AudioInput = { ...audio, wav16k };
    await syncSwitches();
    const order = LADDER_ORDER.stt.filter((id) => id !== "browser");
    return runHedged("stt", order, (id, signal) => STT_PROVIDERS.find((p) => p.id === id)!.transcribe(input, { ...opts, signal }), config.patience.stt);
  },

  /** A clip already stored for these words (free); never makes a new one. */
  async cached(text: string, lang: Lang): Promise<Spoken | null> {
    const clean = text.trim();
    if (!clean) return null;
    const id = audioIdFor(clean, lang);
    return (await audioStore.has(id)) ? { id, url: `/api/audio/${id}`, provider: "cache", cached: true, ms: 0 } : null;
  },

  /** Synthesize (or reuse) speech; returns a URL under /api/audio. */
  async synthesize(text: string, lang: Lang): Promise<Spoken | null> {
    const clean = text.trim();
    if (!clean || !speech.serverTtsAvailable()) return null;
    const id = audioIdFor(clean, lang);
    if (await audioStore.has(id)) return { id, url: `/api/audio/${id}`, provider: "cache", cached: true, ms: 0 };
    const started = making.get(id);
    if (started) return started;
    const make = async (): Promise<Spoken | null> => {
      const order = LADDER_ORDER.tts.filter((p) => p !== "browser");
      await syncSwitches();
      const res = await runHedged("tts", order, (pid, signal) => TTS_PROVIDERS.find((p) => p.id === pid)!.synthesize(clean, lang, signal), config.patience.tts);
      if (!res) return null;
      // In the database, not on local disk: any web server can then serve it.
      // Fixed phrases are kept for reuse; one-off replies are deleted after a day.
      await audioStore.put(id, res.value.data, res.value.mimeType, clipExpiry(clean, lang));
      void usage.addUnits(res.provider, "tts", clean.length).catch((err) => log.debug("usage not counted", { err }));
      return { id, url: `/api/audio/${id}`, provider: res.provider, cached: false, ms: res.ms };
    };
    const job = make().finally(() => making.delete(id));
    making.set(id, job);
    return job;
  },
};

/** A clip's id: the text, language and voice settings it was made with. */
export function audioIdFor(text: string, lang: Lang): string {
  return crypto
    .createHash("sha1")
    .update(`tts-v1|${lang}|${config.ladders.tts.join(",")}|${config.sarvam.ttsModel}|${config.sarvam.ttsSpeaker}|${config.bhashini.ttsGender}|${config.elevenlabs.voiceId}|${text.trim()}`)
    .digest("hex");
}

/** Cached speech ids are 40-character content hashes. */
export function isAudioId(id: string): boolean {
  return /^[a-f0-9]{40}$/.test(id);
}

function registryConfigured(cap: "stt" | "tts", id: string): boolean {
  if (id === "bhashini") return bhashiniConfigured();
  if (cap === "stt") return (id === "wispr" && Boolean(config.wispr.apiKey)) || (id === "sarvam" && Boolean(config.sarvam.apiKey)) || (id === "elevenlabs" && Boolean(config.elevenlabs.apiKey));
  return (id === "sarvam" && Boolean(config.sarvam.apiKey)) || (id === "elevenlabs" && Boolean(config.elevenlabs.apiKey));
}

// ---------------------------------------------------------------------------
// Language model

/** photo = read a court paper. Explaining what it says is "explain". */
export type LlmJob = "photo" | "understand" | "explain";

/** The providers that may do a job, in order: free models on Cloudflare, Groq, Gemini and OpenRouter, then Claude. */
function llmFor(job: LlmJob): LlmProvider[] {
  const out: LlmProvider[] = [];
  if (config.cloudflare.configured && config.cloudflare.use.includes(job)) out.push(cloudflareLlm);
  for (const h of HOSTED_LLMS) if (h.settings().configured && h.settings().use.includes(job)) out.push(h.provider);
  if (config.anthropic.apiKey) out.push(anthropicLlm);
  return out;
}

async function runLlm<T extends object>(job: LlmJob, call: (p: LlmProvider) => Promise<T | null>): Promise<(T & { provider?: string }) | null> {
  await syncSwitches();
  const providers = llmFor(job);
  const r = await runLadder("llm", providers.map((p) => p.id), (id) => call(providers.find((p) => p.id === id)!));
  return r ? { ...r.value, provider: r.provider } : null;
}

export const llm = {
  available(job: LlmJob): boolean {
    return llmFor(job).length > 0;
  },
  async understand(transcript: string, ctx: { stage: string; lang?: Lang; knownCase?: string }): Promise<(Understanding & { provider?: string }) | null> {
    return runLlm("understand", (p) => p.understand(transcript, ctx));
  },
  async readNotice(image: { data: Buffer; mediaType: string }): Promise<(NoticeReading & { provider?: string }) | null> {
    return runLlm("photo", (p) => p.readNotice(image));
  },
  async explain(input: Parameters<LlmProvider["explain"]>[0]): Promise<(ExplainOutput & { provider?: string }) | null> {
    return runLlm("explain", (p) => p.explain(input));
  },
  /** Call 1 of a conversation turn: what they want, and a reply. Runs where understanding runs. */
  async converse(input: ConverseInput): Promise<(Conversed & { provider?: string }) | null> {
    return runLlm("understand", (p) => p.converse(input));
  },
  /** A page command the rules didn't catch: one of the page's own actions, or none. */
  async pickAction(input: CommandPickInput): Promise<(CommandPick & { provider?: string }) | null> {
    const providers = llmFor("understand").filter((p) => p.pickAction);
    if (!providers.length) return null;
    const r = await runLadder("llm", providers.map((p) => p.id), (id) => providers.find((p) => p.id === id)!.pickAction!(input));
    return r ? { ...r.value, provider: r.provider } : null;
  },
  /** Call 2: say what the app found, in Tareekh's own words. */
  async speak(input: SpeakInput): Promise<{ text: string; provider?: string } | null> {
    return runLlm("understand", (p) => p.speak(input));
  },
};

/** The example sentences' vectors, made once per server (in the background if slow). */
let exampleVectors: Promise<{ intent: Understanding["intent"]; vector: number[] }[]> | undefined;
const examples = () =>
  (exampleVectors ??= embed(
    MEANING_SENTENCES.map((e) => e.text),
    15_000,
  ).then(
    (vs) => vs.map((vector, i) => ({ intent: MEANING_SENTENCES[i].intent, vector })),
    (err) => {
      exampleVectors = undefined;
      throw err;
    },
  ));

/**
 * The meaning match: when the rules fell back to a case search and no chat
 * model answered, the closest intent by meaning, if it is clearly close.
 * Bounded: a turn never waits more than `ms` for it.
 */
export const meaning = {
  available(): boolean {
    return embeddingsConfigured();
  },
  async match(text: string, ms = 2_500): Promise<{ intent: Understanding["intent"]; score: number } | null> {
    if (!embeddingsConfigured() || !text.trim()) return null;
    await syncSwitches();
    const started = Date.now();
    const r = await runLadder("llm", ["meaning"], async () => {
      const left = () => ms - (Date.now() - started);
      // The examples are made once; a first turn that can't wait leaves them to finish later.
      const ex = await Promise.race([examples(), new Promise<null>((res) => setTimeout(() => res(null), Math.max(0, left())))]);
      if (!ex || left() < 200) return null;
      const [v] = await embed([text], left());
      return closestIntent(v, ex);
    });
    return r?.value ?? null;
  },
};

/** Tests: make the example vectors again. */
export function resetMeaning(): void {
  exampleVectors = undefined;
}

// ---------------------------------------------------------------------------
// Court data

/** One court lookup: which rung answered, and how long it took. */
export type CourtLookupLog = { at: string; cnr: string; provider?: string; ms: number; found: boolean; unreachable: boolean; tried: string[] };

const courtLogger = log.child("courts");
const RECENT_LOOKUPS: CourtLookupLog[] = [];

function noteLookup(entry: CourtLookupLog): void {
  RECENT_LOOKUPS.unshift(entry);
  RECENT_LOOKUPS.length = Math.min(RECENT_LOOKUPS.length, 20);
  courtLogger.info("court lookup", { ...entry, cnr: entry.cnr.slice(0, 6) + "…" });
}

export const courtData = {
  liveConfigured(): boolean {
    return Boolean(ecourtsIndia.configured() || config.courts.ecourtsApiUrl || config.courts.firecrawlApiKey);
  },
  /** The last lookups this server made, newest first (for the console). */
  recent(): CourtLookupLog[] {
    return [...RECENT_LOOKUPS];
  },
  /** Party-name search is possible only through eCourtsIndia. */
  nameSearchConfigured(): boolean {
    return ecourtsIndia.configured() && !isOpen("courts", "ecourtsindia");
  },
  /** Cases where these names are a party. [] when not configured or the source fails. */
  async searchByName(names: string): Promise<SearchHit[]> {
    if (!courtData.nameSearchConfigured() || !names.trim()) return [];
    const started = Date.now();
    const res = await runLadder("courts", ["ecourtsindia"], () => ecourtsIndia.searchParties(names));
    courtLogger.info("court name search", { ms: Date.now() - started, hits: res?.value.length ?? 0, ok: Boolean(res) });
    return res?.value ?? [];
  },
  /** Order words can be fetched: eCourtsIndia is set and answering. */
  orderTextConfigured(): boolean {
    return ecourtsIndia.configured() && !isOpen("courts", "ecourtsindia");
  },
  /**
   * The words of a case's order dated `date`: by its file when the record has
   * one, otherwise from eCourtsIndia's own copy of the case (which embeds them).
   */
  async latestOrderText(cnr: string, order: { date: string; file?: string }): Promise<string | undefined> {
    if (!courtData.orderTextConfigured()) return undefined;
    if (order.file) return courtData.orderText(cnr, order.file);
    const res = await runLadder("courts", ["ecourtsindia"], () => ecourtsIndia.fetchByCnr(cnr));
    return res?.value.orders.filter((o) => o.date === order.date && o.text).at(-1)?.text;
  },
  /** An order's words from eCourtsIndia, when its record didn't carry them. */
  async orderText(cnr: string, file: string): Promise<string | undefined> {
    if (!ecourtsIndia.configured() || isOpen("courts", "ecourtsindia")) return undefined;
    const res = await runLadder("courts", ["ecourtsindia"], () => ecourtsIndia.orderText(cnr, file));
    return res?.value;
  },
  /**
   * Fetch a case from the first source that has it. `unreachable` is true when
   * a configured live source failed or was skipped because its breaker is
   * open (the caller may then use its saved copy): "not asked" is not "not
   * found".
   */
  async fetch(cnr: string): Promise<{ record: CaseRecord | null; provider?: string; unreachable: boolean; tried: string[] }> {
    const started = Date.now();
    await syncSwitches();
    const live = COURT_PROVIDERS.filter((p) => p.id !== "sample");
    let unreachable = live.some((p) => isConfigured("courts", p.id) && isOpen("courts", p.id));
    const tried: string[] = [];
    const res = await runLadder("courts", live.map((p) => p.id), async (id) => {
      tried.push(id);
      try {
        return await live.find((p) => p.id === id)!.fetchByCnr(cnr);
      } catch (err) {
        unreachable = true;
        throw err;
      }
    });
    if (res) {
      noteLookup({ at: new Date().toISOString(), cnr, provider: res.provider, ms: Date.now() - started, found: Boolean(res.value), unreachable: false, tried });
      return { record: res.value, provider: res.provider, unreachable: false, tried };
    }
    const sample = await COURT_PROVIDERS.find((p) => p.id === "sample")!.fetchByCnr(cnr);
    noteLookup({ at: new Date().toISOString(), cnr, provider: sample ? "sample" : undefined, ms: Date.now() - started, found: Boolean(sample), unreachable, tried });
    return { record: sample, provider: sample ? "sample" : undefined, unreachable, tried };
  },
};

// ---------------------------------------------------------------------------
// Messaging

export const messaging = {
  whatsappConfigured(): boolean {
    return twilioReady() && Boolean(config.twilio.whatsappFrom);
  },
  voiceConfigured(): boolean {
    return twilioReady() && Boolean(config.twilio.voiceFrom);
  },
  async sendWhatsApp(to: string, text: string, audioUrl?: string): Promise<SendResult> {
    if (!messaging.whatsappConfigured()) return { provider: "simulated", ids: [] };
    const r = await runLadder("messaging", ["twilio-whatsapp"], () => twilioMessaging.sendWhatsApp(to, text, audioUrl));
    if (!r) throw new Error("WhatsApp delivery failed");
    return r.value;
  },
  telegramConfigured(): boolean {
    return Boolean(config.telegram.botToken);
  },
  /**
   * Text (with optional tap buttons), then the spoken reply as a voice note.
   * The audio is uploaded from our own store, so Telegram never has to fetch it.
   */
  async sendTelegram(contact: string, text: string, audioPath?: string, buttons?: TelegramButton[][]): Promise<SendResult> {
    if (!messaging.telegramConfigured()) return { provider: "simulated", ids: [] };
    const chatId = chatIdOf(contact);
    const r = await runLadder("messaging", ["telegram"], async () => {
      const ids = [String(await telegram.sendText(chatId, text, buttons))];
      // The text has gone. A voice note that fails is only logged: failing
      // here would send the same text again on every retry.
      try {
        const id = audioPath?.split("/").pop()?.replace(/\.(mp3|wav)$/, "");
        const audio = id ? await audioStore.get(id) : undefined;
        if (audio) ids.push(String(await telegram.sendAudio(chatId, audio)));
      } catch (err) {
        log.warn("telegram voice note not sent; the text was", { component: "telegram", err });
      }
      return { provider: "telegram", ids };
    });
    if (!r) throw new Error("Telegram delivery failed");
    return r.value;
  },
  async call(to: string, opts: { audioUrl?: string; text: string; lang: Lang }): Promise<SendResult> {
    if (!messaging.voiceConfigured()) return { provider: "simulated", ids: [] };
    const r = await runLadder("messaging", ["twilio-voice"], () => twilioMessaging.call(to, opts));
    if (!r) throw new Error("Call failed");
    return r.value;
  },
};

log.debug("adapters registered", { component: "adapters" });
