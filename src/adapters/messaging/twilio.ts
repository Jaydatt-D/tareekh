// Twilio: WhatsApp messages (text + voice note), outbound reminder calls,
// webhook signature checks and media downloads.

import twilio from "twilio";
import { config } from "@/platform/config";
import { AppError } from "@/platform/errors";
import { log } from "@/platform/logger";
import { RecipientError } from "@/platform/registry";
import { LANGS } from "@/core/i18n/languages";
import type { MessagingProvider } from "@/ports";

type TwilioClient = ReturnType<typeof twilio>;
let client: TwilioClient | null = null;

function getClient(): TwilioClient {
  const { accountSid, authToken } = config.twilio;
  if (!accountSid || !authToken) throw new AppError("KEY_NOT_SET", "Twilio keys are not set.");
  if (!client) client = twilio(accountSid, authToken);
  return client;
}

export const toWhatsApp = (phone: string) => (phone.startsWith("whatsapp:") ? phone : `whatsapp:${phone}`);
export const fromWhatsApp = (address: string) => address.replace(/^whatsapp:/, "");

const escapeXml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

/**
 * Twilio errors about the number itself, not Twilio: 21211 invalid 'To',
 * 21610 the person replied STOP, 21612 not reachable, 21614 not a mobile.
 */
const RECIPIENT_CODES = new Set([21211, 21610, 21612, 21614]);

async function twilioCall<T>(send: () => Promise<T>): Promise<T> {
  try {
    return await send();
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    if (typeof code === "number" && RECIPIENT_CODES.has(code)) {
      throw new RecipientError(`Twilio ${code}: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
    }
    throw err;
  }
}

export const twilioMessaging: MessagingProvider = {
  id: "twilio",

  async sendWhatsApp(to, text, audioUrl) {
    const c = getClient();
    if (!config.twilio.whatsappFrom) throw new AppError("KEY_NOT_SET", "TWILIO_WHATSAPP_FROM is not set.");
    const from = toWhatsApp(config.twilio.whatsappFrom);
    const ids: string[] = [];
    ids.push((await twilioCall(() => c.messages.create({ from, to: toWhatsApp(to), body: text }))).sid);
    // Audio sent as its own message shows up as a playable voice note. The
    // text has gone by now, so a failed voice note is only logged: failing
    // here would send the text again on every retry.
    if (audioUrl) {
      try {
        ids.push((await c.messages.create({ from, to: toWhatsApp(to), mediaUrl: [audioUrl] })).sid);
      } catch (err) {
        log.warn("whatsapp voice note not sent; the text was", { component: "twilio", err });
      }
    }
    return { provider: "twilio", ids };
  },

  async call(to, opts) {
    const c = getClient();
    const from = config.twilio.voiceFrom;
    if (!from) throw new AppError("KEY_NOT_SET", "TWILIO_VOICE_FROM is not set.");
    const say = `<Say language="${LANGS[opts.lang].bcp47}">${escapeXml(opts.text)}</Say>`;
    const body = opts.audioUrl ? `<Play>${escapeXml(opts.audioUrl)}</Play>` : say;
    const twiml = `<?xml version="1.0" encoding="UTF-8"?><Response>${body}<Pause length="1"/>${body}</Response>`;
    const call = await twilioCall(() => c.calls.create({ from, to, twiml }));
    return { provider: "twilio", ids: [call.sid] };
  },
};

/**
 * Verify X-Twilio-Signature. The URL must be the public URL Twilio called,
 * so it is rebuilt from PUBLIC_BASE_URL rather than the internal request URL.
 */
export function validTwilioRequest(pathAndQuery: string, params: Record<string, string>, signature: string | null): boolean {
  if (!config.twilio.validateSignature) return true;
  if (!config.twilio.authToken || !signature) return false;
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
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length > 8 * 1024 * 1024) return null;
    return { data, mimeType: res.headers.get("content-type") ?? "application/octet-stream" };
  } catch (err) {
    log.warn("twilio media download failed", { component: "twilio", err });
    return null;
  }
}

export async function formParams(req: Request): Promise<Record<string, string>> {
  const form = await req.formData();
  const params: Record<string, string> = {};
  form.forEach((value, key) => {
    if (typeof value === "string") params[key] = value;
  });
  return params;
}

export const VoiceResponse = twilio.twiml.VoiceResponse;
export const MessagingResponse = twilio.twiml.MessagingResponse;
