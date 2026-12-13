// The client's side of the lawyer console, for one case. A lawyer follows a
// case, not a person: anyone signed in who opens the case sees its lawyers,
// can answer their updates and read their reminders.
//   GET                               → the case's lawyers, updates waiting, messages
//   POST { action: "share", name? }   → a code to give their lawyer (consent)
//   POST { action: "accept"|"decline", id } → answer an update
//   POST { action: "remove", id }     → the lawyer no longer follows the case

import { z } from "zod";
import { isCaseId, normalizeCnr } from "@/core/cnr/cnr";
import { isLang } from "@/core/i18n/languages";
import { accounts, requireOwner, userIdOfOwner } from "@/services/accounts";
import { AppError } from "@/platform/errors";
import { readJson, route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { caseService } from "@/services/case-service";
import { myCases } from "@/platform/repositories/my-cases";
import { clientSide } from "@/services/lawyer-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ cnr: string }> };

async function who(req: Request, ctx: Ctx) {
  const owner = await requireOwner(req);
  enforce(`lawyer-client:${owner}`, LIMITS.turnPerSession);
  const cnr = normalizeCnr((await ctx.params).cnr);
  // A case they added themselves (PAPER-…) can have a lawyer too.
  if (!isCaseId(cnr)) throw new AppError("INVALID_INPUT", "That is not a valid CNR.");
  const langParam = new URL(req.url).searchParams.get("lang");
  return { owner, cnr, lang: isLang(langParam) ? langParam : "hi" } as const;
}

async function view(cnr: string) {
  const [lawyers, pending, messages, answered] = await Promise.all([clientSide.lawyers(cnr), clientSide.pending(cnr), clientSide.messages(cnr), clientSide.answered(cnr)]);
  return {
    lawyers: lawyers.map((l) => ({ id: l.id, name: l.lawyerName, enrolment: l.enrolment, since: l.createdAt })),
    pending: pending.map((r) => ({ id: r.id, lawyer: r.lawyerName, draft: r.draft, createdAt: r.createdAt })),
    messages: messages.map((m) => ({ id: m.id, lawyer: m.lawyerName, kind: m.kind, text: m.text, sendOn: m.sendOn })),
    answered: answered.map((r) => ({ id: r.id, lawyer: r.lawyerName, draft: r.draft, accepted: r.status === "accepted", decidedAt: r.decidedAt })),
  };
}

export const GET = route<Ctx>("case-lawyer", async (req, ctx) => {
  const { cnr } = await who(req, ctx);
  return Response.json(await view(cnr));
});

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("share"), name: z.string().max(80).optional() }),
  z.object({ action: z.enum(["accept", "decline", "remove"]), id: z.number().int().positive() }),
]);

export const POST = route<Ctx>("case-lawyer", async (req, ctx) => {
  const { owner, cnr, lang } = await who(req, ctx);
  const body = await readJson(req, (v) => Body.parse(v));
  if (body.action === "share") {
    if (!(await caseService.peek(cnr).catch(() => null)) && !(await myCases.get(owner, cnr).catch(() => undefined))) throw new AppError("CASE_NOT_FOUND");
    // The lawyer sees the client by the name on their account, unless they give another.
    const named = body.name?.trim() || (await accounts.get(userIdOfOwner(owner) ?? ""))?.name;
    return Response.json(await clientSide.shareCode(owner, cnr, lang, named));
  }
  if (body.action === "remove") await clientSide.remove(cnr, body.id);
  else await clientSide.decide(owner, cnr, body.id, body.action === "accept");
  return Response.json(await view(cnr));
});
