// Listen: makes the spoken clip for one reply, only when the person taps the
// button. Typed messages and taps are answered in text, so a clip is paid
// for only when someone actually wants to hear it. The reply must belong to
// the asking conversation: anyone else's request id gets a 404.

import { z } from "zod";
import { speech } from "@/adapters";
import { isWebSessionId } from "@/core/session-ids";
import { route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { links } from "@/platform/repositories/links";
import { turns } from "@/platform/repositories/turns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  sessionId: z.string().refine(isWebSessionId),
  requestId: z.string().regex(/^[\w-]{8,64}$/),
});

export const POST = route("speak", async (req) => {
  enforce(`speak-ip:${clientIp(req)}`, LIMITS.turnPerIp);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "sessionId and requestId are needed" }, { status: 400 });
  const { sessionId, requestId } = parsed.data;
  // A browser linked to Telegram writes into the chat's conversation.
  const turn = await turns.byRequest(requestId, await links.sessionsOf(await links.conversationFor(sessionId)));
  if (!turn) return Response.json({ error: "No such reply" }, { status: 404 });
  // No paid voice configured: the browser speaks it itself.
  const clip = await speech.synthesize(turn.replyText, turn.lang).catch(() => null);
  return Response.json({ url: clip?.url ?? null });
});
