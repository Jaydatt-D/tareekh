// The app's answer to "Telegram <name> wants to link to this app": a chat
// said yes to this account's code, and nothing is linked until the person
// says yes here too. Whoever saw the code can't link without them.
//   POST { yes } → { linked }   (410 when nothing is waiting)

import { z } from "zod";
import { route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { declineLinkInApp, finishLinkInApp } from "@/services/telegram-service";
import { requireOwner } from "@/services/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ yes: z.boolean() }).passthrough();

export const POST = route("link-confirm", async (req) => {
  const owner = await requireOwner(req);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Say yes or no" }, { status: 400 });
  enforce(`link:${owner}`, LIMITS.turnPerSession);
  const done = parsed.data.yes ? await finishLinkInApp(owner) : await declineLinkInApp(owner);
  if (!done) return Response.json({ error: "Nothing is waiting: make a new code" }, { status: 410 });
  return Response.json({ linked: parsed.data.yes });
});
