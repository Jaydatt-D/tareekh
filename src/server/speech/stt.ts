// Speech to text. Wispr Flow is the primary engine: its API cleans up fillers
// and self-corrections and handles Hinglish. ElevenLabs Scribe is the backup
// when Wispr is not configured, fails, or returns nothing for a regional
// language.

import { config } from "@/lib/config";
import { LANGS, isLang, type Lang } from "@/lib/i18n/languages";
import { knownCases } from "@/server/data/ecourts";

export type SttResult = {
  text: string;
  lang?: Lang;
  engine: "wispr" | "elevenlabs";
  ms: number;
};

export type SttInput = {
  /** 16 kHz mono 16-bit PCM WAV, required by Wispr. */
  wav16k?: Buffer;
  /** Original audio in any format, accepted by ElevenLabs Scribe. */
  original?: { data: Buffer; mimeType: string };
  /** Language hint: the user's language once known. */
  lang?: Lang;
};

/** Court and party names, so Wispr spells them correctly. */
function dictionary(): string[] {
  const words = new Set<string>();
  for (const c of knownCases()) {
    [c.petitioner, c.respondent, c.district, ...Object.values(c.local).flatMap((l) => [l!.petitioner, l!.respondent, l!.district])]
      .filter(Boolean)
      .forEach((w) => words.add(w));
  }
  ["CNR", "eCourts", "Tareekh", "civil court", "family court", "DLSA", "Tele-Law"].forEach((w) => words.add(w));
  return [...words];
}

function iso639(code: string | undefined): Lang | undefined {
  if (!code) return undefined;
  const short = code.toLowerCase().slice(0, 2);
  if (isLang(short)) return short;
  const map: Record<string, Lang> = { hin: "hi", eng: "en", ben: "bn", tam: "ta", mar: "mr", tel: "te", guj: "gu", kan: "kn", mal: "ml", pan: "pa" };
  return map[code.toLowerCase().slice(0, 3)];
}

export async function wisprTranscribe(wav: Buffer, lang?: Lang): Promise<SttResult | null> {
  if (!config.wispr.apiKey) return null;
  const started = Date.now();
  const body: Record<string, unknown> = {
    audio: wav.toString("base64"),
    context: {
      app: { name: "Tareekh", type: "other" },
      dictionary_context: dictionary(),
    },
  };
  // Leave language empty on the first turn so Wispr detects it; afterwards
  // pass the user's language plus English for code-mixed speech.
  if (lang) body.language = lang === "en" ? ["en"] : [lang, "en"];
  try {
    const res = await fetch(`${config.wispr.baseUrl}/api`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.wispr.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.warn("[stt] wispr HTTP", res.status, (await res.text()).slice(0, 200));
      return null;
    }
    const json = (await res.json()) as { text?: string; detected_language?: string };
    return { text: (json.text ?? "").trim(), lang: iso639(json.detected_language) ?? lang, engine: "wispr", ms: Date.now() - started };
  } catch (err) {
    console.warn("[stt] wispr failed:", (err as Error).message);
    return null;
  }
}

export async function elevenTranscribe(audio: { data: Buffer; mimeType: string }, lang?: Lang): Promise<SttResult | null> {
  if (!config.elevenlabs.apiKey) return null;
  const started = Date.now();
  const form = new FormData();
  form.append("model_id", config.elevenlabs.sttModel);
  form.append("file", new Blob([new Uint8Array(audio.data)], { type: audio.mimeType }), "audio");
  if (lang && lang !== "en") form.append("language_code", lang);
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
      method: "POST",
      headers: { "xi-api-key": config.elevenlabs.apiKey },
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      console.warn("[stt] elevenlabs HTTP", res.status, (await res.text()).slice(0, 200));
      return null;
    }
    const json = (await res.json()) as { text?: string; language_code?: string };
    return { text: (json.text ?? "").trim(), lang: iso639(json.language_code) ?? lang, engine: "elevenlabs", ms: Date.now() - started };
  } catch (err) {
    console.warn("[stt] elevenlabs failed:", (err as Error).message);
    return null;
  }
}

/** Text that is empty or obviously garbled (no letters at all). */
function weak(text: string | undefined): boolean {
  if (!text) return true;
  return text.replace(/[^\p{L}\p{N}\p{M}]/gu, "").length < 2;
}

export async function transcribe(input: SttInput): Promise<SttResult | null> {
  let primary: SttResult | null = null;
  if (input.wav16k) primary = await wisprTranscribe(input.wav16k, input.lang);
  if (primary && !weak(primary.text)) return primary;
  const fallbackAudio = input.original ?? (input.wav16k ? { data: input.wav16k, mimeType: "audio/wav" } : undefined);
  if (fallbackAudio) {
    const backup = await elevenTranscribe(fallbackAudio, input.lang);
    if (backup && !weak(backup.text)) return backup;
    if (backup) return backup;
  }
  return primary;
}

export function sttAvailable(): boolean {
  return Boolean(config.wispr.apiKey || config.elevenlabs.apiKey);
}

export const LANG_BCP47 = Object.fromEntries(Object.entries(LANGS).map(([k, v]) => [k, v.bcp47]));
