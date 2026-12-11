// This person's case file: every case they looked up or added, newest first
// (the session id comes in X-Session-Id).
//   POST { case: {...}, source }  → adds a case: linked to the court record
//                                   when its CNR is there, else theirs alone
//   DELETE { cnr }                → removes one, with their updates to it

import { z } from "zod";
import { STAGE_CODES } from "@/core/domain/types";
import { todayIst } from "@/core/speech/format";
import { isWebSessionId } from "@/core/session-ids";
import { AppError } from "@/platform/errors";
import { readJson, route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { caseFile } from "@/platform/repositories/case-file";
import { links } from "@/platform/repositories/links";
import { myCases } from "@/platform/repositories/my-cases";
import { forgetCase, registerCase } from "@/services/case-updates";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const text = (max: number) => z.string().trim().max(max).optional();
const Body = z.object({
  case: z.object({
    cnr: text(24),
    petitioner: text(120),
    respondent: text(120),
    court: text(120),
    district: text(80),
    state: text(60),
    family: z.enum(["civil", "criminal", "cheque", "family", "motor", "other"]).optional(),
    caseType: text(60),
    caseNumber: text(40),
    nextDate: z.string().regex(ISO).optional(),
    stage: z.enum(STAGE_CODES).optional(),
  }),
  source: z.enum(["typed", "paper"]).default("typed"),
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route("cases-mine", async (req) => {
  // A header, never the address: addresses end up in access logs.
  const sessionId = req.headers.get("x-session-id");
  if (!isWebSessionId(sessionId)) return Response.json({ error: "A valid sessionId is needed" }, { status: 400 });
  enforce(`history:${sessionId}`, LIMITS.turnPerSession);
  const owner = await links.conversationFor(sessionId);
  const cases = await caseFile.list(owner, 20);
  // A case kept from a paper or words opens as a page once it is their own case (added since My case).
  const opens = await Promise.all(cases.map(async (c) => c.source === "court" || Boolean(await myCases.get(owner, c.cnr).catch(() => undefined))));
  return Response.json({ cases: cases.map((c, i) => ({ ...c, opens: opens[i] })) });
});

export const POST = route("cases-mine", async (req) => {
  const sessionId = req.headers.get("x-session-id");
  if (!isWebSessionId(sessionId)) return Response.json({ error: "A valid sessionId is needed" }, { status: 400 });
  enforce(`history:${sessionId}`, LIMITS.turnPerSession);
  const body = await readJson(req, (v) => Body.parse(v));
  const today = todayIst();
  // A next date that has passed is not a next date: kept without it.
  const input = { ...body.case, ...(body.case.nextDate && body.case.nextDate < today ? { nextDate: undefined } : {}) };
  const added = await registerCase(await links.conversationFor(sessionId), input, body.source);
  if (!added) throw new AppError("INVALID_INPUT", "Give the CNR, or the names of both sides.");
  return Response.json({ ok: true, cnr: added.cnr, inCourtRecords: added.inCourtRecords });
});

export const DELETE = route("cases-mine", async (req) => {
  const sessionId = req.headers.get("x-session-id");
  if (!isWebSessionId(sessionId)) return Response.json({ error: "A valid sessionId is needed" }, { status: 400 });
  enforce(`history:${sessionId}`, LIMITS.turnPerSession);
  const body = (await req.json().catch(() => null)) as { cnr?: unknown } | null;
  const cnr = typeof body?.cnr === "string" && /^(?:[A-Z]{4}\d{12}|PAPER-[A-F0-9]{10})$/.test(body.cnr) ? body.cnr : null;
  if (!cnr) return Response.json({ error: "A case id is needed" }, { status: 400 });
  // Their updates to it, and their own copy of it, go with it.
  await forgetCase(await links.conversationFor(sessionId), cnr);
  return Response.json({ ok: true });
});
