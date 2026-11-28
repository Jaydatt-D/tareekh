// Twilio voice webhook for incoming calls. Set it as "A call comes in" on
// your Twilio number: {PUBLIC_BASE_URL}/api/twilio/voice

import { converse } from "@/server/conversation/conversation";
import { formParams, validTwilioRequest } from "@/server/channels/twilio";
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
  // Every call starts fresh with the greeting.
  const result = await converse(`call:${phone}`, "voice", { action: "reset" }, phone || undefined);
  return xml(await resultTwiml(result));
}
