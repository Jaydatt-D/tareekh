// Linking the signed-in account to the person's Telegram chat.
//   POST   { cnr? }  → a one-tap t.me link and a 6-digit code (10 minutes, single use)
//   GET              → { linked, bot?, pending?: { name } }
//   DELETE           → unlinks the account's Telegram

import { z } from "zod";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { linkCodes, telegramLinks } from "@/platform/repositories/links";
import { linkService } from "@/services/link-service";
import { botUsername } from "@/services/bot-name";
import { requireOwner, userIdOfOwner } from "@/services/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ cnr: z.string().max(32).optional() }).passthrough();

export const POST = route("link", async (req) => {
  const owner = await requireOwner(req);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  enforce(`link:${owner}`, LIMITS.turnPerSession);
  enforce(`link-ip:${clientIp(req)}`, LIMITS.linkPerIp);
  const bot = await botUsername();
  if (!bot) return Response.json({ error: "Telegram is not set up" }, { status: 404 });
  const raw = parsed.success ? parsed.data.cnr : undefined;
  const cnr = raw ? normalizeCnr(raw) : undefined;
  // The account owns the code: the chat that sends it is linked to this account.
  const keep = cnr && isValidCnr(cnr) ? cnr : undefined;
  const [token, digits] = await Promise.all([linkCodes.create("token", owner, keep), linkCodes.create("digits", owner, keep)]);
  return Response.json({ token: token.code, digits: digits.code, bot, botUrl: `https://t.me/${bot}?start=${token.code}`, expiresAt: token.expiresAt });
});

export const GET = route("link", async (req) => {
  const owner = await requireOwner(req);
  const linked = Boolean(await telegramLinks.chatOf(userIdOfOwner(owner)!));
  const bot = await botUsername();
  // A chat said yes to this account's code and waits for a yes here.
  const offer = await linkCodes.offerFor(owner);
  return Response.json({ linked, ...(bot ? { bot } : {}), ...(offer ? { pending: { name: offer.name } } : {}) });
});

export const DELETE = route("link", async (req) => {
  const owner = await requireOwner(req);
  await linkService.unlinkAccount(owner);
  return Response.json({ linked: false });
});
