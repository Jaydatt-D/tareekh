// GET /api/audio/{id} — cached speech (TTS). Twilio fetches reply audio
// from here too, so it is public; ids are content hashes. Audio lives in the
// database, so every web server can answer.

import { isAudioId } from "@/adapters";
import { audioStore } from "@/platform/repositories/audio";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = (await ctx.params).id.replace(/\.(mp3|wav)$/, "");
  if (!isAudioId(id)) return new Response("Not found", { status: 404 });
  const audio = await audioStore.get(id);
  if (!audio) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(audio.data), {
    headers: {
      "Content-Type": audio.mime,
      "Content-Length": String(audio.data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
