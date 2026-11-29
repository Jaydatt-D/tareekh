// GET /api/v1/status — which capabilities are live, and the Resilience
// Ladder for each. Booleans only; key values are never exposed.

import { LADDER_ORDER, speech } from "@/adapters";
import { hasFfmpeg } from "@/adapters/audio/ffmpeg";
import { keyStatus } from "@/platform/config";
import { route } from "@/platform/http";
import { publicLadder } from "@/platform/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route("status", async () => {
  return Response.json({
    version: process.env.npm_package_version ?? "1.0.0",
    keys: keyStatus(),
    speech: { serverStt: speech.serverSttAvailable(), serverTts: speech.serverTtsAvailable(), ffmpeg: hasFfmpeg() },
    ladder: publicLadder({
      stt: LADDER_ORDER.stt,
      tts: LADDER_ORDER.tts,
      llm: LADDER_ORDER.llm,
      courts: LADDER_ORDER.courts,
      messaging: LADDER_ORDER.messaging,
    }),
  });
});
