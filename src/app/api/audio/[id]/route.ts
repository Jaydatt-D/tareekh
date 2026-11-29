// GET /api/audio/{id} — cached speech (TTS). Twilio fetches reply audio
// from here too, so it is public; ids are content hashes.

import fs from "node:fs";
import { audioFile } from "@/adapters";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const file = audioFile(id.replace(/\.mp3$/, ""));
  if (!file || !fs.existsSync(file)) return new Response("Not found", { status: 404 });
  const data = fs.readFileSync(file);
  // Most voices are MP3; Bhashini returns WAV. Tell them apart by the header.
  const wav = data.subarray(0, 4).toString("ascii") === "RIFF";
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": wav ? "audio/wav" : "audio/mpeg",
      "Content-Length": String(data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
