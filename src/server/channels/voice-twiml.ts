// TwiML for the phone line. With a speech key, each turn is recorded and
// sent to Wispr Flow (or ElevenLabs Scribe). Without one, Twilio's own
// speech recognition (<Gather input="speech">) is used so calls still work.

import type { TurnResult } from "@/server/conversation/conversation";
import { LANGS, type Lang } from "@/lib/i18n/languages";
import { sttAvailable } from "@/server/speech/stt";
import { absoluteAudioUrl, synthesize } from "@/server/speech/tts";
import { VoiceResponse } from "@/server/channels/twilio";

type VR = InstanceType<typeof VoiceResponse>;

async function speak(target: VR | ReturnType<VR["gather"]>, text: string, lang: Lang) {
  const audio = await synthesize(text, lang);
  if (audio) target.play(absoluteAudioUrl(audio.url));
  else target.say({ language: LANGS[lang].bcp47 as never }, text);
}

export async function turnTwiml(text: string, lang: Lang, expectsReply: boolean): Promise<string> {
  const vr = new VoiceResponse();
  const action = "/api/twilio/voice/reply";
  if (!expectsReply) {
    await speak(vr, text, lang);
    vr.pause({ length: 1 });
    vr.hangup();
    return vr.toString();
  }
  if (sttAvailable()) {
    await speak(vr, text, lang);
    vr.record({ action, method: "POST", maxLength: 20, timeout: 3, playBeep: true, trim: "trim-silence" });
  } else {
    const gather = vr.gather({ input: ["speech"], action, method: "POST", language: LANGS[lang].bcp47 as never, speechTimeout: "auto" });
    await speak(gather, text, lang);
  }
  // No input at all: say goodbye instead of looping forever.
  vr.hangup();
  return vr.toString();
}

export async function resultTwiml(result: TurnResult): Promise<string> {
  let text = result.text;
  if (result.answer) text = `${result.text} ${result.answer.needsCheck}`;
  return turnTwiml(text, result.lang, result.expectsReply);
}

export function xml(body: string): Response {
  return new Response(body, { headers: { "Content-Type": "text/xml" } });
}
