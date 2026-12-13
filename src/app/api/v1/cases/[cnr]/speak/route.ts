// POST /api/v1/cases/{cnr}/speak { lang } — the case page's Listen button.
// The clip is made only when someone taps Listen, and only of the case's own
// summary, built here from the case as the person knows it (the court
// record with their own updates, found by their session): text sent by the browser is
// never spoken, so this cannot be used as a free voice service. A clip
// already stored for the same words is reused for free.

import { z } from "zod";
import { speech } from "@/adapters";
import { LANG_CODES } from "@/core/domain/types";
import { isCaseId, normalizeCnr } from "@/core/cnr/cnr";
import { AppError } from "@/platform/errors";
import { route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { myCase, summaryFor } from "@/services/my-case";
import { ownerOfUser, userOf } from "@/services/accounts";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ lang: z.enum(LANG_CODES).default("hi") });

export const POST = route<{ params: Promise<{ cnr: string }> }>("case-speak", async (req, ctx) => {
  enforce(`speak-ip:${clientIp(req)}`, LIMITS.turnPerIp);
  // The same allowance as the case page: each CNR we haven't seen is a paid court lookup.
  enforce(`case-ip:${clientIp(req)}`, LIMITS.caseLookupPerIp);
  const cnr = normalizeCnr((await ctx.params).cnr);
  if (!isCaseId(cnr)) throw new AppError("INVALID_INPUT", "That is not a valid CNR.");
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  const lang = parsed.success ? parsed.data.lang : "hi";
  // The signed-in person's own updates; anyone else hears the court record.
  const user = await userOf(req);
  const res = await myCase(user ? ownerOfUser(user) : undefined, cnr);
  if (!res) throw new AppError("CASE_NOT_FOUND");
  const summary = summaryFor(res, lang);
  // No paid voice configured: null, and the browser speaks it itself.
  const clip = await speech.synthesize(summary, lang).catch(() => null);
  return Response.json({ url: clip?.url ?? null });
});
