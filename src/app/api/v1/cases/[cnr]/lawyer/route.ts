// The client's side of the lawyer console, for one case (the session id comes
// in X-Session-Id, never the address):
//   GET                               → their lawyers, updates waiting, messages
//   POST { action: "share", name? }   → a code to give their lawyer (consent)
//   POST { action: "accept"|"decline", id } → answer an update
//   POST { action: "remove", id }     → the lawyer no longer follows the case

import { z } from "zod";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { isLang } from "@/core/i18n/languages";
import { isWebSessionId } from "@/core/session-ids";
import { AppError } from "@/platform/errors";
import { readJson, route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { links } from "@/platform/repositories/links";
import { caseService } from "@/services/case-service";
import { clientSide } from "@/services/lawyer-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ cnr: string }> };

async function who(req: Request, ctx: Ctx) {
  const sessionId = req.headers.get("x-session-id");
  if (!isWebSessionId(sessionId)) throw new AppError("INVALID_INPUT", "A valid sessionId is needed");
  enforce(`lawyer-client:${sessionId}`, LIMITS.turnPerSession);
  const cnr = normalizeCnr((await ctx.params).cnr);
  if (!isValidCnr(cnr)) throw new AppError("INVALID_INPUT", "That is not a valid CNR.");
  const langParam = new URL(req.url).searchParams.get("lang");
  return { owner: await links.conversationFor(sessionId), cnr, lang: isLang(langParam) ? langParam : "hi" } as const;
}

async function view(owner: string, cnr: string) {
  const [lawyers, pending, messages] = await Promise.all([clientSide.lawyers(owner, cnr), clientSide.pending(owner, cnr), clientSide.messages(owner, cnr)]);
  return {
    lawyers: lawyers.map((l) => ({ id: l.id, name: l.lawyerName, enrolment: l.enrolment, since: l.createdAt })),
    pending: pending.map((r) => ({ id: r.id, lawyer: r.lawyerName, draft: r.draft, createdAt: r.createdAt })),
    messages: messages.map((m) => ({ id: m.id, lawyer: m.lawyerName, kind: m.kind, text: m.text, sendOn: m.sendOn })),
  };
}

export const GET = route<Ctx>("case-lawyer", async (req, ctx) => {
  const { owner, cnr } = await who(req, ctx);
  return Response.json(await view(owner, cnr));
});

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("share"), name: z.string().max(80).optional() }),
  z.object({ action: z.enum(["accept", "decline", "remove"]), id: z.number().int().positive() }),
]);

export const POST = route<Ctx>("case-lawyer", async (req, ctx) => {
  const { owner, cnr, lang } = await who(req, ctx);
  const body = await readJson(req, (v) => Body.parse(v));
  if (body.action === "share") {
    if (!(await caseService.peek(cnr))) throw new AppError("CASE_NOT_FOUND");
    return Response.json(await clientSide.shareCode(owner, cnr, lang, body.name));
  }
  if (body.action === "remove") await clientSide.remove(owner, body.id);
  else await clientSide.decide(owner, body.id, body.action === "accept");
  return Response.json(await view(owner, cnr));
});
