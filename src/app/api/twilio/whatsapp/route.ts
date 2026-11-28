// Twilio WhatsApp webhook. Set it as "When a message comes in" on your
// WhatsApp sender (or the sandbox) as {PUBLIC_BASE_URL}/api/twilio/whatsapp.
//
// We answer the webhook at once with empty TwiML and do the work after the
// response, then reply through the Twilio API: a text message plus the same
// reply as a voice note.

import { after } from "next/server";
import { converse, type TurnInput } from "@/server/conversation/conversation";
import { db } from "@/server/data/db";
import { transcribePhoneAudio } from "@/server/channels/phone";
import { absoluteAudioUrl, synthesize } from "@/server/speech/tts";
import { downloadTwilioMedia, formParams, fromWhatsApp, sendWhatsApp, validTwilioRequest } from "@/server/channels/twilio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';

export async function POST(req: Request) {
  const params = await formParams(req);
  const url = new URL(req.url);
  if (!validTwilioRequest(url.pathname + url.search, params, req.headers.get("x-twilio-signature"))) {
    return new Response("Invalid signature", { status: 403 });
  }

  const from = params.From ?? "";
  const phone = fromWhatsApp(from);
  if (!phone) return new Response(EMPTY_TWIML, { headers: { "Content-Type": "text/xml" } });

  after(async () => {
    try {
      await handleMessage(phone, params);
    } catch (err) {
      console.error("[whatsapp] failed:", err);
    }
  });

  return new Response(EMPTY_TWIML, { headers: { "Content-Type": "text/xml" } });
}

async function handleMessage(phone: string, params: Record<string, string>) {
  const sessionId = `wa:${phone}`;
  const session = db.getSession(sessionId, () => ({ id: sessionId, channel: "whatsapp", lang: "hi", stage: "idle", failures: 0, updatedAt: "" }));
  const input: TurnInput = {};
  const numMedia = Number(params.NumMedia ?? "0");
  const mediaUrl = params.MediaUrl0;
  const mediaType = params.MediaContentType0 ?? "";

  if (numMedia > 0 && mediaUrl && mediaType.startsWith("audio/")) {
    const media = await downloadTwilioMedia(mediaUrl);
    const stt = media ? await transcribePhoneAudio(media, session.stage === "idle" && !session.lastCnr ? undefined : session.lang) : null;
    input.text = stt?.text ?? "";
    if (stt?.lang) input.langHint = stt.lang;
    console.log(`[whatsapp] ${phone} voice note -> "${input.text}" (${stt?.engine ?? "no stt"})`);
  } else if (numMedia > 0 && mediaUrl && mediaType.startsWith("image/")) {
    const media = await downloadTwilioMedia(mediaUrl);
    if (media) input.image = { data: media.data, mediaType };
  } else {
    // Typed messages still work, for people who prefer them.
    input.text = params.Body ?? "";
  }

  const result = await converse(sessionId, "whatsapp", input, phone);
  const audio = await synthesize(result.text, result.lang);

  let body = result.text;
  if (result.options?.length) body += `\n\n${result.options.map((o, i) => `${i + 1}. ${o.label}`).join("\n")}`;
  if (result.answer) {
    body = `*${result.answer.nextDateLabel ?? ""}*\n${result.text}\n\n_${result.answer.needsCheck}_`;
    if (result.answer.sampleData) body += "\n(sample data)";
  }
  await sendWhatsApp(phone, body, audio ? absoluteAudioUrl(audio.url) : undefined);
}
