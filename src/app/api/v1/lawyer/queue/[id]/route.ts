// The volunteer queue for lawyers: take a request, give it back, or mark it
// done (with the CNR found, which subscribes the person to reminders as the
// operator console does).

import { z } from "zod";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { AppError } from "@/platform/errors";
import { readJson, route } from "@/platform/http";
import { messaging } from "@/adapters";
import { assist } from "@/platform/repositories/assist";
import { deliveryChannelFor } from "@/platform/repositories/outbox";
import { caseService } from "@/services/case-service";
import { outboxService } from "@/services/outbox-service";
import { requireLawyer } from "@/services/lawyer-auth";
import { lawyerQueue } from "@/services/lawyer-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.discriminatedUnion("action", [z.object({ action: z.enum(["take", "release"]) }), z.object({ action: z.literal("message"), text: z.string().trim().min(1).max(1000) }), z.object({ action: z.literal("resolve"), cnr: z.string().max(40).optional(), note: z.string().max(500).optional() })]);

export const POST = route<{ params: Promise<{ id: string }> }>("lawyer.queue", async (req, ctx) => {
  const lawyer = await requireLawyer(req);
  const id = Number((await ctx.params).id);
  const existing = await assist.get(id);
  if (!existing) throw new AppError("NOT_FOUND");
  const body = await readJson(req, (v) => Body.parse(v));
  if (body.action === "take" || body.action === "release") {
    await lawyerQueue.claim(lawyer.id, id, body.action === "take");
    return Response.json({ ok: true });
  }
  // Only the lawyer who took it writes to the person or closes it.
  const mine = (await lawyerQueue.list()).find((a) => a.id === id)?.claimedBy === lawyer.id;
  if (!mine) throw new AppError("INVALID_INPUT", "Take the request first.");
  if (body.action === "message") {
    // They asked on Telegram: the lawyer's words go to that chat, signed.
    if (!existing.contact?.startsWith("tg:")) throw new AppError("INVALID_INPUT", "This person can be reached by phone only.");
    const sent = await messaging.sendTelegram(existing.contact, `${body.text}\n\n— ${lawyer.name}, volunteer lawyer (Tareekh)`);
    return Response.json({ ok: true, sent: sent.provider !== "simulated" });
  }
  if (body.action !== "resolve") throw new AppError("INVALID_INPUT");
  const cnr = body.cnr ? normalizeCnr(body.cnr) : undefined;
  if (cnr && !isValidCnr(cnr)) throw new AppError("INVALID_INPUT", "That is not a valid CNR.");
  if (cnr) {
    const found = await caseService.get(cnr, { track: true });
    if (!found) throw new AppError("CASE_NOT_FOUND");
    if (existing.contact) await outboxService.subscribe(found.record, existing.contact, deliveryChannelFor("web", existing.contact), existing.lang);
  }
  return Response.json({ request: await assist.resolve(id, { status: "resolved", resolvedCnr: cnr, note: body.note }) });
});
