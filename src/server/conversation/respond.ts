// Shared glue for the web route: run a turn and attach the spoken audio.

import { converse, type TurnInput, type TurnResult } from "@/server/conversation/conversation";
import type { Channel } from "@/server/data/db";
import { synthesize } from "@/server/speech/tts";

export type SpokenTurn = {
  result: TurnResult;
  audioUrl?: string;
  ttsEngine: "elevenlabs" | "browser";
  timings: Record<string, number>;
};

export async function spokenTurn(
  sessionId: string,
  channel: Channel,
  input: TurnInput,
  phone?: string,
  timings: Record<string, number> = {},
): Promise<SpokenTurn> {
  let t = Date.now();
  const result = await converse(sessionId, channel, input, phone);
  timings.understandAndLookupMs = Date.now() - t;
  t = Date.now();
  const audio = await synthesize(result.text, result.lang);
  timings.ttsMs = Date.now() - t;
  return { result, audioUrl: audio?.url, ttsEngine: audio ? "elevenlabs" : "browser", timings };
}
