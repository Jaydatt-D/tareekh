// This person's case file: every case they looked up or added, newest first
// (whose: the signed-in account).
//   POST { case: {...}, source, withoutCnr? } → adds a case: linked to the court record
//                                   when its CNR is there and the names agree, else theirs
//                                   alone; 409 { problem: "cnr_mismatch", courtTitle } when
//                                   the CNR is another case (sent again with withoutCnr)
//   DELETE { cnr }                → removes one, with their updates to it

import { z } from "zod";
import { STAGE_CODES } from "@/core/domain/types";
import { todayIst } from "@/core/speech/format";
import { requireOwner } from "@/services/accounts";
import { AppError } from "@/platform/errors";
import { readJson, route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { caseFile } from "@/platform/repositories/case-file";
import { myCases } from "@/platform/repositories/my-cases";
import { forgetCase, registerCase } from "@/services/case-updates";
import { isLang, phraseLang } from "@/core/i18n/languages";
import { journeyPosition } from "@/core/lexicon/journeys";
import { stageText } from "@/core/lexicon/stages";
import { shortDate } from "@/core/speech/format";
import { myCase } from "@/services/my-case";
import { clientSide } from "@/services/lawyer-service";
import type { Lang } from "@/core/domain/types";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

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
  withoutCnr: z.boolean().optional(),
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route("cases-mine", async (req) => {
  // Whose cases: the signed-in account (from its session cookie), never an id the browser sends.
  const owner = await requireOwner(req);
  enforce(`history:${owner}`, LIMITS.turnPerSession);
  const cases = await caseFile.list(owner, 20);
  // A case kept from a paper or words opens as a page once it is their own case (added since My case).
  const opens = await Promise.all(cases.map(async (c) => c.source === "court" || Boolean(await myCases.get(owner, c.cnr).catch(() => undefined))));
  // For the cards and the numbers above them: where each case is, how many
  // hearings it has had, how it ended, and lawyer updates waiting for a yes.
  // Best effort, from the saved copy: a case that can't be read shows without them.
  const langParam = new URL(req.url).searchParams.get("lang");
  const lang: Lang = isLang(langParam) ? langParam : "hi";
  const details = await Promise.all(cases.map((c, i) => (opens[i] ? detailOf(owner, c.cnr, lang).catch(() => undefined) : undefined)));
  // The next date as the case stands now (the court's, or the person's own update), not the one saved when it was first looked up.
  return Response.json({
    cases: cases.map((c, i) => {
      const d = details[i];
      if (!d) return { ...c, opens: opens[i] };
      const { next, ...detail } = d;
      return { ...c, nextDate: next ?? undefined, opens: opens[i], detail };
    }),
  });
});

export const POST = route("cases-mine", async (req) => {
  // Whose cases: the signed-in account (from its session cookie), never an id the browser sends.
  const owner = await requireOwner(req);
  enforce(`history:${owner}`, LIMITS.turnPerSession);
  const body = await readJson(req, (v) => Body.parse(v));
  const today = todayIst();
  // A next date that has passed is not a next date: kept without it.
  const input = { ...body.case, ...(body.case.nextDate && body.case.nextDate < today ? { nextDate: undefined } : {}) };
  // withoutCnr: they were told the CNR is another case, and add theirs without it.
  const added = await registerCase(owner, body.withoutCnr ? { ...input, cnr: undefined } : input, body.source);
  if (!added) throw new AppError("INVALID_INPUT", "Give the CNR, or the names of both sides.");
  if ("mismatch" in added) return Response.json({ problem: "cnr_mismatch", cnr: added.cnr, courtTitle: added.courtTitle, court: added.court }, { status: 409 });
  return Response.json({ ok: true, cnr: added.cnr, inCourtRecords: added.inCourtRecords });
});

export const DELETE = route("cases-mine", async (req) => {
  // Whose cases: the signed-in account (from its session cookie), never an id the browser sends.
  const owner = await requireOwner(req);
  enforce(`history:${owner}`, LIMITS.turnPerSession);
  const body = (await req.json().catch(() => null)) as { cnr?: unknown } | null;
  const cnr = typeof body?.cnr === "string" && /^(?:[A-Z]{4}\d{12}|PAPER-[A-F0-9]{10})$/.test(body.cnr) ? body.cnr : null;
  if (!cnr) return Response.json({ error: "A case id is needed" }, { status: 400 });
  // Their updates to it, and their own copy of it, go with it.
  await forgetCase(owner, cnr);
  return Response.json({ ok: true });
});

async function detailOf(owner: string, cnr: string, lang: Lang) {
  const mc = await myCase(owner, cnr, { peek: true });
  if (!mc) return undefined;
  const pl = phraseLang(lang);
  const pos = journeyPosition(mc.record);
  const today = todayIst();
  const waiting = await clientSide.pending(cnr).catch(() => []);
  const first = waiting[0];
  // The newest update from their lawyer that they accepted: on the card, so
  // My cases shows it as the case page does.
  const fromLawyer = mc.entries.filter((e) => e.by === "lawyer").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return {
    step: pos.index + 1,
    steps: pos.steps.length,
    stageName: stageText(pos.steps[pos.index]?.stage ?? pos.current, pl).name,
    hearings: mc.record.hearings.filter((h) => h.date <= today).length,
    ...(mc.record.status.disposed ? { disposed: { ...(mc.record.status.decisionDate ? { label: shortDate(mc.record.status.decisionDate, pl) } : {}), ...(mc.record.status.nature ? { nature: mc.record.status.nature } : {}) } } : {}),
    waiting: waiting.length,
    next: !mc.record.status.disposed && mc.record.nextHearing ? mc.record.nextHearing.date : null,
    ...(fromLawyer
      ? {
          accepted: {
            on: fromLawyer.createdAt,
            ...(fromLawyer.note ? { note: fromLawyer.note } : {}),
            ...(fromLawyer.nextDate ? { nextLabel: shortDate(fromLawyer.nextDate, pl) } : {}),
            ...(fromLawyer.stage ? { stageName: stageText(fromLawyer.stage, pl).name } : {}),
          },
        }
      : {}),
    ...(first ? { update: { lawyer: first.lawyerName ?? "", note: first.draft.note ?? "", ...(first.draft.nextDate ? { nextLabel: shortDate(first.draft.nextDate, pl) } : {}) } } : {}),
  };
}
