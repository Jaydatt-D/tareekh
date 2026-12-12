// POST /api/v1/console/assist/{id} { status, cnr?, note? } — a volunteer
// resolves a request. With a CNR and a phone number on the request, the
// person is subscribed and told by message that their case was found.

import { z } from "zod";
import { AppError } from "@/platform/errors";
import { readJson, requireConsole, route } from "@/platform/http";
import { assist } from "@/platform/repositories/assist";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { caseService } from "@/services/case-service";
import { deliveryChannelFor } from "@/platform/repositories/outbox";
import { outboxService } from "@/services/outbox-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  status: z.enum(["resolved", "closed", "open"]),
  cnr: z.string().optional(),
  note: z.string().max(500).optional(),
});

export const POST = route<{ params: Promise<{ id: string }> }>("console.assist", async (req, ctx) => {
  requireConsole(req);
  const id = Number((await ctx.params).id);
  const existing = await assist.get(id);
  if (!existing) throw new AppError("NOT_FOUND");
  const body = await readJson(req, (v) => Body.parse(v));
  const cnr = body.cnr ? normalizeCnr(body.cnr) : undefined;
  if (cnr && !isValidCnr(cnr)) throw new AppError("INVALID_INPUT", "That is not a valid CNR.");
  if (cnr) {
    const found = await caseService.get(cnr, { track: true });
    if (!found) throw new AppError("CASE_NOT_FOUND");
    if (existing.contact) await outboxService.subscribe(found.record, existing.contact, deliveryChannelFor("web", existing.contact), existing.lang);
  }
  return Response.json({ request: await assist.resolve(id, { status: body.status, resolvedCnr: cnr, note: body.note }) });
});
