// Each spoken reply on a call lands here: a recording (when a speech key is
// set) or Twilio's own speech result (when it is not).

import { log, runWithContext } from "@/platform/logger";
import { newRequestId } from "@/platform/http";
import { formParams, validTwilioRequest, VoiceResponse } from "@/services/twilio-glue";
import { callReply } from "@/services/phone-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const params = await formParams(req);
  const url = new URL(req.url);
  if (!validTwilioRequest(url.pathname + url.search, params, req.headers.get("x-twilio-signature"))) {
    return new Response("Invalid signature", { status: 403 });
  }
  try {
    const twiml = await runWithContext({ requestId: newRequestId() }, () => callReply(params.From ?? "", params));
    return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
  } catch (err) {
    log.error("call turn failed", { component: "twilio", err });
    const vr = new VoiceResponse();
    vr.say({ language: "hi-IN" as never }, "माफ़ कीजिए, कुछ गड़बड़ हो गई। कृपया थोड़ी देर बाद फिर कॉल करें।");
    vr.hangup();
    return new Response(vr.toString(), { headers: { "Content-Type": "text/xml" } });
  }
}
