// Speech-to-text adapters. Each returns null when it has nothing useful and
// throws on real failures, so the registry can count failures and fall
// through to the next provider.
//
//   Wispr Flow   – POST {WISPR_API_URL}/api, 16 kHz WAV as base64, removes
//                  fillers and keeps self-corrections. https://api-docs.wisprflow.ai
//   Sarvam       – POST https://api.sarvam.ai/speech-to-text (saaras:v4),
//                  22 Indian languages, auto-detect. https://docs.sarvam.ai
//   Bhashini     – Government of India (MeitY), AI4Bharat models; see
//                  adapters/speech/bhashini.ts.
//   ElevenLabs   – POST https://api.elevenlabs.io/v1/speech-to-text (Scribe).

import { config } from "@/platform/config";
import { isLang } from "@/core/i18n/languages";
import type { Lang } from "@/core/domain/types";
import type { AudioInput, SttProvider, SttResult } from "@/ports";
import { withTimeout } from "@/adapters/abort";
import { sarvamFetch } from "@/adapters/sarvam-keys";
import { bhashiniStt } from "@/adapters/speech/bhashini";

function toLang(code: string | null | undefined): Lang | undefined {
  if (!code) return undefined;
  const short = code.toLowerCase().slice(0, 2);
  if (isLang(short)) return short;
  const iso3: Record<string, Lang> = { hin: "hi", eng: "en", ben: "bn", tam: "ta", mar: "mr", tel: "te", guj: "gu", kan: "kn", mal: "ml", pan: "pa" };
  return iso3[code.toLowerCase().slice(0, 3)];
}

function weak(text: string | undefined): boolean {
  return !text || text.replace(/[^\p{L}\p{N}\p{M}]/gu, "").length < 2;
}

/** Sounds a service wrote down instead of words: "(background noise)", "[music]", "<noise>", "♪". */
const SOUND_LABELS = /\([^)]*\)|\[[^\]]*\]|<[^>]*>|[♪♫]/gu;

/**
 * What the person said, without sound labels. A service that answered but
 * heard no words gives "": nothing was said, and the next service is not
 * asked (and paid) to guess at the noise.
 */
function heard(text: string | undefined, lang: Lang | undefined): SttResult {
  const words = (text ?? "").replace(SOUND_LABELS, " ").replace(/\s+/g, " ").trim();
  return weak(words) ? { text: "" } : { text: words, lang };
}

async function failOnHttp(res: Response, who: string): Promise<never> {
  const body = (await res.text().catch(() => "")).slice(0, 200);
  throw new Error(`${who} HTTP ${res.status}: ${body}`);
}

export const wispr: SttProvider = {
  id: "wispr",
  async transcribe(audio: AudioInput, opts): Promise<SttResult | null> {
    const key = config.wispr.apiKey;
    if (!key || !audio.wav16k) return null;
    const body: Record<string, unknown> = {
      audio: audio.wav16k.toString("base64"),
      context: { app: { name: "Tareekh", type: "other" }, dictionary_context: opts.keywords.slice(0, 200) },
    };
    // First turn: let Wispr detect the language. Later: the person's language plus English for code-mixing.
    if (opts.lang) body.language = opts.lang === "en" ? ["en"] : [opts.lang, "en"];
    const res = await fetch(`${config.wispr.baseUrl}/api`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: withTimeout(15_000, opts.signal),
    });
    if (!res.ok) await failOnHttp(res, "wispr");
    const json = (await res.json()) as { text?: string; detected_language?: string };
    return heard(json.text, toLang(json.detected_language) ?? opts.lang);
  },
};

export const sarvamStt: SttProvider = {
  id: "sarvam",
  async transcribe(audio: AudioInput, opts): Promise<SttResult | null> {
    if (!config.sarvam.apiKey) return null;
    const bytes = audio.wav16k ?? audio.data;
    const type = audio.wav16k ? "audio/wav" : audio.mimeType;
    const signal = withTimeout(15_000, opts.signal);
    // One time limit for the whole call; a refused key moves on to the next at once.
    const res = await sarvamFetch("https://api.sarvam.ai/speech-to-text", (key) => {
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(bytes)], { type }), type.includes("wav") ? "audio.wav" : "audio");
      form.append("model", config.sarvam.sttModel);
      form.append("mode", "transcribe");
      form.append("language_code", opts.lang ? `${opts.lang}-IN` : "unknown");
      return { method: "POST", headers: { "api-subscription-key": key }, body: form, signal };
    });
    if (!res.ok) await failOnHttp(res, "sarvam");
    const json = (await res.json()) as { transcript?: string; language_code?: string | null };
    return heard(json.transcript, toLang(json.language_code) ?? opts.lang);
  },
};

export const elevenStt: SttProvider = {
  id: "elevenlabs",
  async transcribe(audio: AudioInput, opts): Promise<SttResult | null> {
    const key = config.elevenlabs.apiKey;
    if (!key) return null;
    const form = new FormData();
    form.append("model_id", config.elevenlabs.sttModel);
    // Words only: no "(background noise)" or "(music)" written into what was said.
    form.append("tag_audio_events", "false");
    form.append("file", new Blob([new Uint8Array(audio.data)], { type: audio.mimeType }), "audio");
    if (opts.lang && opts.lang !== "en") form.append("language_code", opts.lang);
    const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
      method: "POST",
      headers: { "xi-api-key": key },
      body: form,
      signal: withTimeout(20_000, opts.signal),
    });
    if (!res.ok) await failOnHttp(res, "elevenlabs");
    const json = (await res.json()) as { text?: string; language_code?: string };
    return heard(json.text, toLang(json.language_code) ?? opts.lang);
  },
};

export const STT_PROVIDERS: SttProvider[] = [wispr, sarvamStt, bhashiniStt, elevenStt];
