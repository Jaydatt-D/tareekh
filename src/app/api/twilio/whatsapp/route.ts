// Twilio WhatsApp webhook: set "When a message comes in" on your WhatsApp
// sender (or the sandbox) to {PUBLIC_BASE_URL}/api/twilio/whatsapp.
// We acknowledge at once with empty TwiML, then reply through the Twilio API
// (text + voice note) after the response is sent.

import { after } from "next/server";
import { log, runWithContext } from "@/platform/logger";
import { newRequestId } from "@/platform/http";
import { take, LIMITS } from "@/platform/rate-limit";
import { formParams, fromWhatsApp, validTwilioRequest } from "@/services/twilio-glue";
import { whatsappMessage } from "@/services/phone-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMPTY = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
const xml = (body: string, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/xml" } });

export async function POST(req: Request) {
  const params = await formParams(req);
  const url = new URL(req.url);
  if (!validTwilioRequest(url.pathname + url.search, params, req.headers.get("x-twilio-signature"))) {
    log.warn("rejected WhatsApp webhook with a bad signature", { component: "twilio" });
    return new Response("Invalid signature", { status: 403 });
  }
  const phone = fromWhatsApp(params.From ?? "");
  if (!phone) return xml(EMPTY);
  // Every message comes from Twilio's own servers: limit each sender, not the address.
  if (!take(`wh:${phone}`, LIMITS.webhookPerChat)) return xml(EMPTY, 429);
  const requestId = newRequestId();
  after(() =>
    runWithContext({ requestId }, async () => {
      try {
        await whatsappMessage(phone, params);
      } catch (err) {
        log.error("WhatsApp turn failed", { component: "twilio", err });
      }
    }),
  );
  return xml(EMPTY);
}
