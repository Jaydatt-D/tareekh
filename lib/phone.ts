// Turning phone audio (WhatsApp voice notes, call recordings) into text.

import { toWav16k } from "./audio";
import type { Lang } from "./languages";
import { transcribe, type SttResult } from "./stt";

export async function transcribePhoneAudio(audio: { data: Buffer; mimeType: string }, lang?: Lang): Promise<SttResult | null> {
  const wav16k = (await toWav16k(audio.data)) ?? undefined;
  return transcribe({ wav16k, original: audio, lang });
}
