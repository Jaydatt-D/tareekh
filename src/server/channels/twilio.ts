// Twilio: WhatsApp messages (text + voice note), outbound reminder calls,
// webhook signature checks and media downloads.

import twilio from "twilio";
import { config } from "@/lib/config";

type TwilioClient = ReturnType<typeof twilio>;
let client: TwilioClient | null = null;

export class KeyNotSetError extends Error {
  constructor(what: string) {
    super(`${what} key not set`);
  }
}

function getClient(): TwilioClient {
  const { accountSid, authToken } = config.twilio;
  if (!accountSid || !authToken) throw new KeyNotSetError("Twilio");
  if (!client) client = twilio(accountSid, authToken);
  return client;
}

export function toWhatsApp(phone: string): string {
  return phone.startsWith("whatsapp:") ? phone : `whatsapp:${phone}`;
}

export function fromWhatsApp(address: string): string {
  return address.replace(/^whatsapp:/, "");
}

export async function sendWhatsApp(to: string, body: string, mediaUrl?: string): Promise<string[]> {
  const c = getClient();
  if (!config.twilio.whatsappFrom) throw new KeyNotSetError("TWILIO_WHATSAPP_FROM");
  const from = toWhatsApp(config.twilio.whatsappFrom);
  const sids: string[] = [];
  const text = await c.messages.create({ from, to: toWhatsApp(to), body });
  sids.push(text.sid);
  // WhatsApp shows audio sent as its own message as a playable voice note.
  if (mediaUrl) {
    const audio = await c.messages.create({ from, to: toWhatsApp(to), mediaUrl: [mediaUrl] });
    sids.push(audio.sid);
  }
  return sids;
}

export async function placeCall(to: string, twimlXml: string): Promise<string> {
  const c = getClient();
  if (!config.twilio.voiceFrom) throw new KeyNotSetError("TWILIO_VOICE_FROM");
  const call = await c.calls.create({ from: config.twilio.voiceFrom, to, twiml: twimlXml });
  return call.sid;
}

/**
 * Verify X-Twilio-Signature. The URL must be the public URL Twilio called,
 * so it is rebuilt from PUBLIC_BASE_URL rather than the internal request URL.
 */
export function validTwilioRequest(pathAndQuery: string, params: Record<string, string>, signature: string | null): boolean {
  if (!config.twilio.validateSignature) return true;
  if (!config.twilio.authToken) return false;
  if (!signature) return false;
  return twilio.validateRequest(config.twilio.authToken, signature, `${config.publicBaseUrl}${pathAndQuery}`, params);
}

/** Download media Twilio hosts (WhatsApp attachments, call recordings). */
export async function downloadTwilioMedia(url: string): Promise<{ data: Buffer; mimeType: string } | null> {
  const { accountSid, authToken } = config.twilio;
  try {
    const res = await fetch(url, {
      headers: accountSid && authToken ? { Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}` } : {},
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return { data: Buffer.from(await res.arrayBuffer()), mimeType: res.headers.get("content-type") ?? "application/octet-stream" };
  } catch (err) {
    console.warn("[twilio] media download failed:", (err as Error).message);
    return null;
  }
}

export const VoiceResponse = twilio.twiml.VoiceResponse;
export const MessagingResponse = twilio.twiml.MessagingResponse;

export async function formParams(req: Request): Promise<Record<string, string>> {
  const form = await req.formData();
  const params: Record<string, string> = {};
  form.forEach((value, key) => {
    if (typeof value === "string") params[key] = value;
  });
  return params;
}
