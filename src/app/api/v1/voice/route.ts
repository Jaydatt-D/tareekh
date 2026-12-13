// A human voice for any words the app says on its own (the page mic's
// phrases, "read this page", a lawyer's reminder, the lawyer's preview), not
// only for chat replies. Same voices and order as the chat (Sarvam, then
// Bhashini, then ElevenLabs), cached per text. These voices cost money, so
// only someone signed in (a person or a lawyer) may ask, within limits. No
// paid voice, or it failed: { url: null }, and the browser speaks instead.

import { z } from "zod";
import type { Lang } from "@/core/domain/types";
import { speech } from "@/adapters";
import { isLang } from "@/core/i18n/languages";
import { route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { userOf, ownerOfUser } from "@/services/accounts";
import { requireLawyer } from "@/services/lawyer-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Read this page" sends up to 2,000 characters. */
const VOICE_TEXT_MAX = 2000;

const Body = z.object({ text: z.string().trim().min(1).max(VOICE_TEXT_MAX), lang: z.custom<Lang>((v) => isLang(v)) });

export const POST = route("voice", async (req) => {
  enforce(`voice-ip:${clientIp(req)}`, LIMITS.turnPerIp);
  const user = await userOf(req);
  const who = user ? ownerOfUser(user) : `lawyer:${(await requireLawyer(req)).id}`;
  enforce(`voice:${who}`, LIMITS.turnPerSession);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "text and lang are needed" }, { status: 400 });
  const clip = await speech.synthesize(parsed.data.text, parsed.data.lang).catch(() => null);
  return Response.json({ url: clip?.url ?? null });
});
