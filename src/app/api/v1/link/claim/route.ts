// The bot's /link gives a web link with a one-time token; opening it calls
// this, which joins this browser to that chat. Only tokens made by the bot
// (owner tg-<chat>) can be claimed here.

import { z } from "zod";
import { isWebSessionId } from "@/core/session-ids";
import { route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { linkCodes } from "@/platform/repositories/links";
import { linkService } from "@/services/link-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ sessionId: z.string().refine(isWebSessionId), token: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/) });

export const POST = route("link-claim", async (req) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "No such link" }, { status: 410 });
  const { sessionId, token } = parsed.data;
  enforce(`link:${sessionId}`, LIMITS.turnPerSession);
  const code = await linkCodes.consume(token, "token");
  if (!code || !code.ownerId.startsWith("tg-")) return Response.json({ error: "This link was used or has expired" }, { status: 410 });
  // The link came from the chat's side, perhaps from someone else: this
  // browser's own cases and conversation stay its own (they come back on
  // unlink), and the app asks before claiming.
  await linkService.join(sessionId, code.ownerId, { carry: false });
  return Response.json({ linked: true, ...(code.cnr ? { cnr: code.cnr } : {}) });
});
