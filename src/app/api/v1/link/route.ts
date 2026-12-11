// Linking this browser to the person's Telegram chat.
//   POST   { sessionId, cnr? } → a one-tap t.me link and a 6-digit code (10 minutes, single use)
//   GET    (X-Session-Id)     → { linked, bot?, pending?: { name } }
//   DELETE { sessionId }       → unlinks this browser

import { z } from "zod";
import { isWebSessionId } from "@/core/session-ids";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { linkCodes, links } from "@/platform/repositories/links";
import { linkService } from "@/services/link-service";
import { botUsername } from "@/services/bot-name";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ sessionId: z.string().refine(isWebSessionId), cnr: z.string().max(32).optional() });

export const POST = route("link", async (req) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "A valid sessionId is needed" }, { status: 400 });
  const { sessionId } = parsed.data;
  enforce(`link:${sessionId}`, LIMITS.turnPerSession);
  enforce(`link-ip:${clientIp(req)}`, LIMITS.linkPerIp);
  const bot = await botUsername();
  if (!bot) return Response.json({ error: "Telegram is not set up" }, { status: 404 });
  const cnr = parsed.data.cnr ? normalizeCnr(parsed.data.cnr) : undefined;
  // The browser itself owns the code, even if it is linked already: using it
  // moves this browser to the chat that sends it.
  const owner = sessionId;
  const keep = cnr && isValidCnr(cnr) ? cnr : undefined;
  const [token, digits] = await Promise.all([linkCodes.create("token", owner, keep), linkCodes.create("digits", owner, keep)]);
  return Response.json({ token: token.code, digits: digits.code, bot, botUrl: `https://t.me/${bot}?start=${token.code}`, expiresAt: token.expiresAt });
});

export const GET = route("link", async (req) => {
  // A header, never the address: addresses end up in access logs.
  const sessionId = req.headers.get("x-session-id");
  if (!isWebSessionId(sessionId)) return Response.json({ error: "A valid sessionId is needed" }, { status: 400 });
  const linked = (await links.conversationFor(sessionId)) !== sessionId;
  const bot = await botUsername();
  // A chat said yes to this browser's code and waits for the browser's yes.
  const offer = await linkCodes.offerFor(sessionId);
  return Response.json({ linked, ...(bot ? { bot } : {}), ...(offer ? { pending: { name: offer.name } } : {}) });
});

export const DELETE = route("link", async (req) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "A valid sessionId is needed" }, { status: 400 });
  await linkService.unlinkWeb(parsed.data.sessionId);
  return Response.json({ linked: false });
});
