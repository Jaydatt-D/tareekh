// Text to speech with ElevenLabs. Replies are cached on disk by a hash of
// (voice, model, text) and served from /api/audio/{id}.mp3, so the same
// sentence is generated once and Twilio can fetch it by public URL.
// Without a key, the web app speaks with the browser's own voice instead.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config } from "@/lib/config";
import type { Lang } from "@/lib/i18n/languages";

export function audioDir(): string {
  return path.join(config.dataDir, "audio");
}

export function audioPath(id: string): string | null {
  if (!/^[a-f0-9]{40}$/.test(id)) return null;
  return path.join(audioDir(), `${id}.mp3`);
}

export function ttsAvailable(): boolean {
  return Boolean(config.elevenlabs.apiKey);
}

export type TtsResult = { id: string; url: string; ms: number; cached: boolean };

export async function synthesize(text: string, lang: Lang): Promise<TtsResult | null> {
  if (!config.elevenlabs.apiKey || !text.trim()) return null;
  const { voiceId, ttsModel } = config.elevenlabs;
  const id = crypto.createHash("sha1").update(`${voiceId}|${ttsModel}|${lang}|${text}`).digest("hex");
  const file = audioPath(id)!;
  const url = `/api/audio/${id}.mp3`;
  if (fs.existsSync(file)) return { id, url, ms: 0, cached: true };

  const started = Date.now();
  const body: Record<string, unknown> = {
    text,
    model_id: ttsModel,
    voice_settings: { stability: 0.5, similarity_boost: 0.75 },
  };
  // Newer multilingual models accept a language hint; older ones ignore it.
  if (!ttsModel.includes("multilingual_v2")) body.language_code = lang;
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": config.elevenlabs.apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (!res.ok) {
      console.warn("[tts] elevenlabs HTTP", res.status, (await res.text()).slice(0, 200));
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(audioDir(), { recursive: true });
    fs.writeFileSync(file, buf);
    return { id, url, ms: Date.now() - started, cached: false };
  } catch (err) {
    console.warn("[tts] elevenlabs failed:", (err as Error).message);
    return null;
  }
}

export function absoluteAudioUrl(relative: string): string {
  return `${config.publicBaseUrl}${relative}`;
}
