// The bot's /link gives a web link with a one-time token; opening it calls
// this, which links that chat to the signed-in account. Only tokens made by
// the bot (owner tg-<chat>) can be claimed here.

import { z } from "zod";
import { route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { linkCodes } from "@/platform/repositories/links";
import { linkService } from "@/services/link-service";
import { requireOwner } from "@/services/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/) }).passthrough();

export const POST = route("link-claim", async (req) => {
  const owner = await requireOwner(req);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "No such link" }, { status: 410 });
  enforce(`link:${owner}`, LIMITS.turnPerSession);
  const code = await linkCodes.consume(parsed.data.token, "token");
  if (!code || !/^tg-\d+$/.test(code.ownerId)) return Response.json({ error: "This link was used or has expired" }, { status: 410 });
  // The app asked "link this Telegram?" before calling this.
  await linkService.join(owner, code.ownerId);
  return Response.json({ linked: true, ...(code.cnr ? { cnr: code.cnr } : {}) });
});
