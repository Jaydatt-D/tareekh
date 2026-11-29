// The phone line and the WhatsApp bot: both are thin channels over the same
// turn service. Phone turns are recorded and transcribed through the STT
// ladder when a speech key is set; without one, Twilio's own speech
// recognition (<Gather input="speech">) keeps calls working.

import { speech } from "@/adapters";
import { downloadTwilioMedia, sendWhatsAppReply, VoiceResponse } from "@/services/twilio-glue";
import { config } from "@/platform/config";
import { log, maskContact } from "@/platform/logger";
import { sessions } from "@/platform/repositories/sessions";
import { LANGS } from "@/core/i18n/languages";
import { phrases } from "@/core/i18n/phrases";
import type { Lang } from "@/core/domain/types";
import { runTurn, type TurnResult } from "@/services/turn-service";

const logger = log.child("phone");

type VR = InstanceType<typeof VoiceResponse>;

async function speak(target: VR | ReturnType<VR["gather"]>, text: string, lang: Lang): Promise<void> {
  const audio = await speech.synthesize(text, lang).catch(() => null);
  if (audio) target.play(`${config.publicBaseUrl}${audio.url}`);
  else target.say({ language: LANGS[lang].bcp47 as never }, text);
}

export async function turnTwiml(result: Pick<TurnResult, "text" | "lang" | "expectsReply" | "card">): Promise<string> {
  const vr = new VoiceResponse();
  const action = "/api/twilio/voice/reply";
  const text = result.card ? `${result.text} ${phrases(result.lang).needsCheck}` : result.text;
  if (!result.expectsReply) {
    await speak(vr, text, result.lang);
    vr.pause({ length: 1 });
    vr.hangup();
    return vr.toString();
  }
  if (speech.serverSttAvailable()) {
    await speak(vr, text, result.lang);
    vr.record({ action, method: "POST", maxLength: 20, timeout: 3, playBeep: true, trim: "trim-silence" });
  } else {
    const gather = vr.gather({ input: ["speech"], action, method: "POST", language: LANGS[result.lang].bcp47 as never, speechTimeout: "auto" });
    await speak(gather, text, result.lang);
  }
  vr.hangup();
  return vr.toString();
}

export async function callStarted(phone: string): Promise<string> {
  const result = await runTurn({ sessionId: callSession(phone), channel: "voice", action: "reset", phone: phone || undefined, source: "phone" });
  return turnTwiml(result);
}

export async function callReply(phone: string, params: Record<string, string>): Promise<string> {
  const sessionId = callSession(phone);
  const text = params.SpeechResult ?? "";
  let audio: { data: Buffer; mimeType: string } | undefined;
  if (!text && params.RecordingUrl) {
    const media = await downloadTwilioMedia(`${params.RecordingUrl}.wav`);
    if (media) audio = media;
  }
  const result = await runTurn({ sessionId, channel: "voice", text: text || undefined, audio, phone: phone || undefined, source: "phone" });
  logger.info("call turn", { phone: maskContact(phone), kind: result.kind });
  return turnTwiml(result);
}

const callSession = (phone: string) => `call-${phone.replace(/\D/g, "") || "anon"}`;
const waSession = (phone: string) => `wa-${phone.replace(/\D/g, "")}`;

/** A WhatsApp message (text, voice note or photo) → reply as text + voice note. */
export async function whatsappMessage(phone: string, params: Record<string, string>): Promise<void> {
  const sessionId = waSession(phone);
  const numMedia = Number(params.NumMedia ?? "0");
  const mediaUrl = params.MediaUrl0;
  const mediaType = params.MediaContentType0 ?? "";
  let result: TurnResult;
  if (numMedia > 0 && mediaUrl && mediaType.startsWith("audio/")) {
    const media = await downloadTwilioMedia(mediaUrl);
    result = await runTurn({ sessionId, channel: "whatsapp", phone, audio: media ?? undefined, text: media ? undefined : "", source: "whatsapp" });
  } else if (numMedia > 0 && mediaUrl && mediaType.startsWith("image/")) {
    const media = await downloadTwilioMedia(mediaUrl);
    result = await runTurn({ sessionId, channel: "whatsapp", phone, image: media ? { data: media.data, mediaType } : undefined, text: media ? undefined : "", source: "whatsapp" });
  } else {
    // Typed messages still work, for people who prefer them.
    const session = await sessions.get(sessionId);
    const body = (params.Body ?? "").trim();
    const choice = session?.stage === "choose" && /^[12]$/.test(body) ? session.candidates?.[Number(body) - 1] : undefined;
    result = choice
      ? await runTurn({ sessionId, channel: "whatsapp", phone, action: "choose", choice, source: "whatsapp" })
      : await runTurn({ sessionId, channel: "whatsapp", phone, text: body, source: "whatsapp" });
  }
  await sendWhatsAppReply(phone, result);
}
