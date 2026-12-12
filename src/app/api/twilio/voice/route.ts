// Twilio voice webhook for incoming calls: set "A call comes in" on your
// Twilio number to {PUBLIC_BASE_URL}/api/twilio/voice.

import { log, runWithContext } from "@/platform/logger";
import { newRequestId } from "@/platform/http";
import { formParams, validTwilioRequest } from "@/services/twilio-glue";
import { callStarted } from "@/services/phone-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const params = await formParams(req);
  const url = new URL(req.url);
  if (!validTwilioRequest(url.pathname + url.search, params, req.headers.get("x-twilio-signature"))) {
    log.warn("rejected voice webhook with a bad signature", { component: "twilio" });
    return new Response("Invalid signature", { status: 403 });
  }
  const twiml = await runWithContext({ requestId: newRequestId() }, () => callStarted(params.From ?? ""));
  return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
}
