// Text-to-speech adapters.
//
//   Sarvam Bulbul – POST https://api.sarvam.ai/text-to-speech, 11 Indian
//                   languages, returns base64 audio. https://docs.sarvam.ai
//   ElevenLabs    – POST https://api.elevenlabs.io/v1/text-to-speech/{voice}.
//
// Without either key the web app speaks with the browser's own voice, and the
// phone line uses Twilio <Say>.

import { config } from "@/platform/config";
import { LANGS } from "@/core/i18n/languages";
import type { TtsAudio, TtsProvider } from "@/ports";
import { withTimeout } from "@/adapters/abort";
import { sarvamFetch } from "@/adapters/sarvam-keys";
import { bhashiniTts } from "@/adapters/speech/bhashini";

async function failOnHttp(res: Response, who: string): Promise<never> {
  const body = (await res.text().catch(() => "")).slice(0, 200);
  throw new Error(`${who} HTTP ${res.status}: ${body}`);
}

const SARVAM_LANGS = new Set(["hi", "bn", "ta", "te", "gu", "kn", "ml", "mr", "pa", "en"]);

export const sarvamTts: TtsProvider = {
  id: "sarvam",
  async synthesize(text, lang, signal): Promise<TtsAudio | null> {
    if (!config.sarvam.apiKey || !SARVAM_LANGS.has(lang)) return null;
    const signal15 = withTimeout(15_000, signal);
    const res = await sarvamFetch("https://api.sarvam.ai/text-to-speech", (key) => ({
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text.slice(0, 2500),
        language_code: LANGS[lang].bcp47,
        model: config.sarvam.ttsModel,
        speaker: config.sarvam.ttsSpeaker,
        pace: 0.95,
        output_audio_codec: "mp3",
      }),
      signal: signal15,
    }));
    if (!res.ok) await failOnHttp(res, "sarvam");
    const json = (await res.json()) as { audios?: string[] };
    const b64 = json.audios?.[0];
    return b64 ? { data: Buffer.from(b64, "base64"), mimeType: "audio/mpeg" } : null;
  },
};

export const elevenTts: TtsProvider = {
  id: "elevenlabs",
  async synthesize(text, lang, signal): Promise<TtsAudio | null> {
    const key = config.elevenlabs.apiKey;
    if (!key) return null;
    const { voiceId, ttsModel } = config.elevenlabs;
    const body: Record<string, unknown> = { text, model_id: ttsModel, voice_settings: { stability: 0.5, similarity_boost: 0.75 } };
    // Newer models accept a language hint; multilingual_v2 detects it from the text.
    if (!ttsModel.includes("multilingual_v2")) body.language_code = lang;
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify(body),
      signal: withTimeout(20_000, signal),
    });
    if (!res.ok) await failOnHttp(res, "elevenlabs");
    return { data: Buffer.from(await res.arrayBuffer()), mimeType: "audio/mpeg" };
  },
};

export const TTS_PROVIDERS: TtsProvider[] = [sarvamTts, bhashiniTts, elevenTts];
