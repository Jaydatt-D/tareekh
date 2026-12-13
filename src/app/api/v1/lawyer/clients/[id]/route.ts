// Actions on one client's case: propose an update (the client must accept it)
// (or take it back before they answer), or leave a reminder or note on their
// case page (or take it back before they see it).

import { z } from "zod";
import { STAGE_CODES } from "@/core/domain/types";
import { readJson, route } from "@/platform/http";
import { requireLawyer } from "@/services/lawyer-auth";
import { lawyerSide, MESSAGE_MAX } from "@/services/lawyer-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const stage = z.enum(STAGE_CODES as unknown as [string, ...string[]]);
const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("propose"),
    happenedOn: day,
    stage: stage.optional(),
    nextDate: day.optional(),
    nextStage: stage.optional(),
    note: z.string().max(200).optional(),
  }),
  z.object({ action: z.literal("withdraw"), requestId: z.number().int().positive() }),
  z.object({ action: z.literal("unsend"), messageId: z.number().int().positive() }),
  z.object({ action: z.literal("message"), kind: z.enum(["reminder", "note"]), text: z.string().min(1).max(MESSAGE_MAX), sendOn: day.optional() }),
]);

export const POST = route<{ params: Promise<{ id: string }> }>("lawyer.client", async (req, ctx) => {
  const lawyer = await requireLawyer(req);
  const id = Number((await ctx.params).id);
  const body = await readJson(req, (v) => Body.parse(v));
  if (body.action === "propose") {
    const draft = { happenedOn: body.happenedOn, stage: body.stage, nextDate: body.nextDate, nextStage: body.nextStage, note: body.note };
    return Response.json({ request: await lawyerSide.propose(lawyer.id, id, draft as Parameters<typeof lawyerSide.propose>[2]) });
  }
  if (body.action === "withdraw") {
    await lawyerSide.withdraw(lawyer.id, id, body.requestId);
    return Response.json({ ok: true });
  }
  if (body.action === "unsend") {
    await lawyerSide.unsend(lawyer.id, id, body.messageId);
    return Response.json({ ok: true });
  }
  return Response.json({ message: await lawyerSide.message(lawyer.id, id, body) });
});
