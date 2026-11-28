import fs from "node:fs";
import { audioPath } from "@/server/speech/tts";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const id = file.replace(/\.mp3$/, "");
  const p = audioPath(id);
  if (!p || !fs.existsSync(p)) return new Response("Not found", { status: 404 });
  const data = fs.readFileSync(p);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
