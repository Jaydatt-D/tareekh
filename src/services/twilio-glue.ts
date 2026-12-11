// Formatting a turn result for WhatsApp, and re-exports of the Twilio helpers
// the channel code needs.

import { config } from "@/platform/config";
import { messaging, speech } from "@/adapters";
import { phrases } from "@/core/i18n/phrases";
import { ui } from "@/core/i18n/ui";
import type { TurnResult } from "@/services/turn-service";

export { downloadTwilioMedia, formParams, fromWhatsApp, validTwilioRequest, VoiceResponse } from "@/adapters/messaging/twilio";

/** A WhatsApp message: bold date line, the spoken text, numbered options, provenance. */
export function whatsappBody(result: TurnResult): string {
  const l = ui(result.lang);
  let body = result.text;
  if (result.options?.length) body += `\n\n${result.options.map((o, i) => `${i + 1}. ${o.label}`).join("\n")}`;
  if (result.card) {
    const head = result.card.next ? `*${l.nextDate}: ${result.card.next.label}, ${result.card.next.weekday}*\n` : "";
    body = `${head}${result.text}\n\n_${phrases(result.lang).needsCheck}_`;
  }
  // The general-advice note, last and set apart.
  if (result.footnote) body += `\n\n_* ${result.footnote}_`;
  return body;
}

export async function sendWhatsAppReply(phone: string, result: TurnResult): Promise<void> {
  const audio = result.speech.url ? { url: result.speech.url } : await speech.synthesize(result.text, result.lang).catch(() => null);
  await messaging.sendWhatsApp(phone, whatsappBody(result), audio ? `${config.publicBaseUrl}${audio.url}` : undefined);
}
