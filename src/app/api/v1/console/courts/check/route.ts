import { courtData } from "@/adapters";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { AppError } from "@/platform/errors";
import { requireConsole, route } from "@/platform/http";
import { caseService } from "@/services/case-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Look one case up live, skipping the saved copy, and say which rung of the
 * court ladder answered and how long it took. Uses one paid lookup.
 */
export const POST = route("console.courts.check", async (req) => {
  requireConsole(req);
  const body = (await req.json().catch(() => ({}))) as { cnr?: unknown };
  const cnr = normalizeCnr(typeof body.cnr === "string" ? body.cnr : "");
  if (!isValidCnr(cnr)) throw new AppError("INVALID_INPUT", "That is not a 16-character CNR.");
  const started = Date.now();
  const res = await caseService.get(cnr, { fresh: true });
  const ms = Date.now() - started;
  const last = courtData.recent().find((r) => r.cnr === cnr);
  const r = res?.record;
  return Response.json({
    cnr,
    found: Boolean(r),
    provider: res?.provider ?? null,
    live: r?.source.kind === "live",
    outdated: res?.outdated ?? false,
    ms,
    tried: last?.tried ?? [],
    liveConfigured: courtData.liveConfigured(),
    title: r ? `${r.petitioners[0]?.name ?? "?"} vs ${r.respondents[0]?.name ?? "?"}` : null,
    court: r?.court.name ?? null,
    nextDate: r?.nextHearing?.date ?? null,
    disposed: r?.status.disposed ?? null,
    hearings: r?.hearings.length ?? 0,
    orders: r?.orders.length ?? 0,
    ordersWithText: r?.orders.filter((o) => o.text).length ?? 0,
  });
});
