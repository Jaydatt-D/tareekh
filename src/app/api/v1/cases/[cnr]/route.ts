// GET /api/v1/cases/{cnr}?lang=hi — the case card (journey, timeline,
// provenance) for the case page.

import { AppError } from "@/platform/errors";
import { route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { isLang } from "@/core/i18n/languages";
import { composeAnswer } from "@/core/grounding/templates";
import { caseCard } from "@/services/case-card";
import { caseService } from "@/services/case-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route<{ params: Promise<{ cnr: string }> }>("case", async (req, ctx) => {
  // Each CNR we haven't seen is a paid court lookup.
  enforce(`case-ip:${clientIp(req)}`, LIMITS.caseLookupPerIp);
  const cnr = normalizeCnr((await ctx.params).cnr);
  if (!isValidCnr(cnr)) throw new AppError("INVALID_INPUT", "That is not a valid CNR.");
  const langParam = new URL(req.url).searchParams.get("lang");
  const lang = isLang(langParam) ? langParam : "hi";
  const res = await caseService.get(cnr);
  if (!res) throw new AppError("CASE_NOT_FOUND");
  return Response.json({
    card: await caseCard(res.record, lang, { outdated: res.outdated }),
    summary: composeAnswer(res.record, lang, { outdated: res.outdated }).text,
  });
});
