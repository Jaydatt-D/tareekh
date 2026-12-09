// Speech sent inside the reply, as a data: address. The audio was just made by
// this server; asking for it in a second request could reach another server
// that does not have it (on Vercel each server has its own database file), and
// the reply would then switch to the browser's voice halfway through.

import { isAudioId } from "@/adapters";
import { audioStore } from "@/platform/repositories/audio";

/** Above this, send the address instead: a long reply should not be held up. */
const MAX_BYTES = 1_500_000;

export async function inlineAudio(url: string | undefined): Promise<string | undefined> {
  const id = url?.match(/^\/api\/audio\/([^/?]+)$/)?.[1];
  if (!id || !isAudioId(id)) return url;
  try {
    const audio = await audioStore.get(id);
    if (!audio || audio.data.length > MAX_BYTES) return url;
    return `data:${audio.mime};base64,${audio.data.toString("base64")}`;
  } catch {
    return url;
  }
}
