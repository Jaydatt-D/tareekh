// Each spoken reply on a call lands here: a recording (when a speech key is
// set) or Twilio's own speech result (when it is not).

import { converse } from "@/server/conversation/conversation";
import { db } from "@/server/data/db";
import { transcribePhoneAudio } from "@/server/channels/phone";
import { downloadTwilioMedia, formParams, validTwilioRequest } from "@/server/channels/twilio";
import { resultTwiml, xml } from "@/server/channels/voice-twiml";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const params = await formParams(req);
  const url = new URL(req.url);
  if (!validTwilioRequest(url.pathname + url.search, params, req.headers.get("x-twilio-signature"))) {
    return new Response("Invalid signature", { status: 403 });
  }
  const phone = params.From ?? "";
  const sessionId = `call:${phone}`;
  const session = db.getSession(sessionId, () => ({ id: sessionId, channel: "voice", lang: "hi", stage: "idle", failures: 0, updatedAt: "" }));

  let text = params.SpeechResult ?? "";
  let langHint;
  if (!text && params.RecordingUrl) {
    const media = await downloadTwilioMedia(`${params.RecordingUrl}.wav`);
    const stt = media ? await transcribePhoneAudio(media, session.lastCnr || session.stage !== "idle" ? session.lang : undefined) : null;
    text = stt?.text ?? "";
    langHint = stt?.lang;
    console.log(`[voice] ${phone} -> "${text}" (${stt?.engine ?? "no stt"})`);
  }

  const result = await converse(sessionId, "voice", { text, langHint }, phone || undefined);
  return xml(await resultTwiml(result));
}
