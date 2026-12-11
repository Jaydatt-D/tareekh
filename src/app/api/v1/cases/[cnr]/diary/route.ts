// The person's own case diary for one case (the session id comes in
// X-Session-Id, never the address).
//   POST { words }                → reads loose words into an update, saves nothing
//   POST { entry: {...} }         → saves an update the person checked
//   DELETE { id }                 → removes one of their own updates
// The card returned shows the updates laid over the court record.

import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { draftProblem, type DiaryDraft } from "@/core/diary/overlay";
import { draftFromWords } from "@/core/diary/parse";
import { isLang } from "@/core/i18n/languages";
import { partyName, courtName } from "@/core/grounding/ledger";
import { phraseLang } from "@/core/i18n/languages";
import { isWebSessionId } from "@/core/session-ids";
import { AppError } from "@/platform/errors";
import { route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { caseDiary, isStageCode } from "@/platform/repositories/case-diary";
import { caseFile } from "@/platform/repositories/case-file";
import { links } from "@/platform/repositories/links";
import { caseCard } from "@/services/case-card";
import { caseService } from "@/services/case-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ cnr: string }> };
const ISO = /^\d{4}-\d{2}-\d{2}$/;

async function who(req: Request, ctx: Ctx) {
  const sessionId = req.headers.get("x-session-id");
  if (!isWebSessionId(sessionId)) throw new AppError("INVALID_INPUT", "A valid sessionId is needed");
  enforce(`diary:${sessionId}`, LIMITS.turnPerSession);
  const cnr = normalizeCnr((await ctx.params).cnr);
  if (!isValidCnr(cnr)) throw new AppError("INVALID_INPUT", "That is not a valid CNR.");
  const langParam = new URL(req.url).searchParams.get("lang");
  return { owner: await links.conversationFor(sessionId), cnr, lang: isLang(langParam) ? langParam : "hi" } as const;
}

/** Only known fields, in the right shape. */
function toDraft(v: unknown): DiaryDraft | null {
  if (!v || typeof v !== "object") return null;
  const e = v as Record<string, unknown>;
  if (typeof e.happenedOn !== "string" || !ISO.test(e.happenedOn)) return null;
  const d: DiaryDraft = { happenedOn: e.happenedOn };
  if (isStageCode(e.stage)) d.stage = e.stage;
  if (typeof e.nextDate === "string" && ISO.test(e.nextDate)) d.nextDate = e.nextDate;
  if (isStageCode(e.nextStage)) d.nextStage = e.nextStage;
  if (typeof e.note === "string" && e.note.trim()) d.note = e.note.trim().slice(0, 200);
  return d;
}

async function card(owner: string, cnr: string, lang: Parameters<typeof caseCard>[1]) {
  const res = await caseService.get(cnr);
  if (!res) throw new AppError("CASE_NOT_FOUND");
  return { res, card: await caseCard(res.record, lang, { outdated: res.outdated, diary: await caseDiary.list(owner, cnr) }) };
}

export const GET = route<Ctx>("case-diary", async (req, ctx) => {
  const { owner, cnr, lang } = await who(req, ctx);
  return Response.json({ card: (await card(owner, cnr, lang)).card });
});

export const POST = route<Ctx>("case-diary", async (req, ctx) => {
  const { owner, cnr, lang } = await who(req, ctx);
  const body = (await req.json().catch(() => null)) as { words?: unknown; entry?: unknown } | null;
  if (typeof body?.words === "string") {
    const draft = draftFromWords(body.words.slice(0, 500));
    return Response.json({ draft, problem: draft ? draftProblem(draft) : "empty" });
  }
  const draft = toDraft(body?.entry);
  if (!draft) throw new AppError("INVALID_INPUT", "An update needs a day (yyyy-mm-dd).");
  const problem = draftProblem(draft);
  if (problem) return Response.json({ error: "This update can't be saved", problem }, { status: 400 });
  const { res } = await card(owner, cnr, lang);
  await caseDiary.add(owner, cnr, draft, "typed");
  // Keep the case in their case file, so "my cases" lists it.
  if (!(await caseFile.get(owner, cnr))) {
    const pl = phraseLang(lang);
    await caseFile.record(owner, {
      cnr,
      title: `${partyName(res.record.petitioners[0], pl)} vs ${partyName(res.record.respondents[0], pl)}`,
      court: courtName(res.record, pl),
      nextDate: res.record.nextHearing?.date,
    });
  }
  return Response.json({ card: (await card(owner, cnr, lang)).card });
});

export const DELETE = route<Ctx>("case-diary", async (req, ctx) => {
  const { owner, cnr, lang } = await who(req, ctx);
  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof body?.id === "number" && Number.isInteger(body.id) && body.id > 0 ? body.id : null;
  if (!id) throw new AppError("INVALID_INPUT", "An update id is needed");
  await caseDiary.remove(owner, id);
  return Response.json({ card: (await card(owner, cnr, lang)).card });
});
