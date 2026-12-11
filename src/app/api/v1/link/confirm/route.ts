// The browser's answer to "Telegram <name> wants to link to this app": a chat
// said yes to this browser's code, and nothing joins until the browser says
// yes too. Whoever saw the code can't link without the person at this screen.
//   POST { sessionId, yes } → { linked }   (410 when nothing is waiting)

import { z } from "zod";
import { isWebSessionId } from "@/core/session-ids";
import { route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { declineLinkInApp, finishLinkInApp } from "@/services/telegram-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ sessionId: z.string().refine(isWebSessionId), yes: z.boolean() });

export const POST = route("link-confirm", async (req) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "A valid sessionId is needed" }, { status: 400 });
  const { sessionId, yes } = parsed.data;
  enforce(`link:${sessionId}`, LIMITS.turnPerSession);
  const done = yes ? await finishLinkInApp(sessionId) : await declineLinkInApp(sessionId);
  if (!done) return Response.json({ error: "Nothing is waiting: make a new code" }, { status: 410 });
  return Response.json({ linked: yes });
});
