// What a person changes about their case, and what follows from it: their
// updates (add, change, remove) and the cases they add themselves. After any
// change, the case as they know it is worked out again, their reminders are
// re-planned for it, and My cases shows the new next date.

import crypto from "node:crypto";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import type { CaseFamily, CaseRecord, StageCode } from "@/core/domain/types";
import { draftProblem, type DiaryBy, type DiaryDraft, type DiaryEntry } from "@/core/diary/overlay";
import { establishmentFor } from "@/core/gazetteer/courts";
import { partiesAgree } from "@/core/resolve/parties-agree";
import { todayIst } from "@/core/speech/format";
import { log } from "@/platform/logger";
import { caseDiary } from "@/platform/repositories/case-diary";
import { caseFile } from "@/platform/repositories/case-file";
import { myCases, type MyCaseSource } from "@/platform/repositories/my-cases";
import { subscriptions } from "@/platform/repositories/outbox";
import { caseService } from "@/services/case-service";
import { myCase, type MyCase } from "@/services/my-case";
import { outboxService } from "@/services/outbox-service";

const logger = log.child("case-updates");

/** Work the case out again, re-plan this person's reminders, and refresh My cases. */
export async function afterChange(ownerId: string, cnr: string): Promise<MyCase | null> {
  const mc = await myCase(ownerId, cnr);
  if (!mc) return null;
  try {
    for (const s of await subscriptions.forOwner(ownerId, cnr)) await outboxService.replanFor(mc.record, s);
  } catch (err) {
    logger.warn("reminders not re-planned", { err });
  }
  const open = !mc.record.status.disposed ? mc.record.nextHearing?.date : undefined;
  await caseFile.setNext(ownerId, cnr, open ?? null).catch(() => undefined);
  return mc;
}

export async function addUpdate(ownerId: string, cnr: string, d: DiaryDraft, by: DiaryBy): Promise<{ entry: DiaryEntry; mc: MyCase | null }> {
  const entry = await caseDiary.add(ownerId, cnr, d, by);
  return { entry, mc: await afterChange(ownerId, cnr) };
}

/** With `cnr`, the case's lawyer entries can be changed and removed too, not only the person's own. */
export async function changeUpdate(ownerId: string, id: number, d: DiaryDraft, cnr?: string): Promise<MyCase | null | undefined> {
  const saved = await caseDiary.update(ownerId, id, d, cnr);
  return saved ? afterChange(ownerId, saved.cnr) : undefined;
}

export async function removeUpdate(ownerId: string, id: number, cnr?: string): Promise<MyCase | null | undefined> {
  const entry = await caseDiary.get(ownerId, id, cnr);
  if (!entry || !(await caseDiary.remove(ownerId, id, cnr))) return undefined;
  return afterChange(ownerId, entry.cnr);
}

/** What a person gives to add a case: read off a paper, or typed. */
export type NewCase = {
  cnr?: string;
  petitioner?: string;
  respondent?: string;
  court?: string;
  district?: string;
  state?: string;
  family?: CaseFamily;
  caseType?: string;
  caseNumber?: string;
  nextDate?: string;
  stage?: StageCode;
  nextStage?: StageCode;
};

/** Free text from a paper or a person, safe to keep and repeat: no links, short. */
function clean(s: string | undefined, max = 80): string | undefined {
  const t = (s ?? "").replace(/\b(?:https?:\/\/|www\.)\S*/gi, " ").replace(/[<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  return t || undefined;
}

export type Registered = { cnr: string; inCourtRecords: boolean; title: string; court?: string };
/** The CNR given is another case in the court records (other parties): nothing was kept. */
export type CnrMismatch = { mismatch: true; cnr: string; courtTitle: string; court: string };

/**
 * Add a case to this person's cases. A CNR the court records have links to
 * that case (the paper's date and step become their update). Otherwise the
 * case is theirs alone: kept with what they gave, private to them.
 * Null when there is too little to know it by (no CNR and not both parties).
 */
export async function registerCase(ownerId: string, input: NewCase, source: MyCaseSource, opts: { checked?: boolean } = {}): Promise<Registered | CnrMismatch | null> {
  const raw = normalizeCnr(input.cnr ?? "");
  const cnr = isValidCnr(raw) ? raw : undefined;
  const petitioner = clean(input.petitioner);
  const respondent = clean(input.respondent);
  if (!cnr && !(petitioner && respondent)) return null;
  const by: DiaryBy = source === "paper" ? "paper" : source === "said" ? "said" : "typed";
  const today = todayIst();
  const update: DiaryDraft = { happenedOn: today, ...(input.stage ? { stage: input.stage } : {}), ...(input.nextDate ? { nextDate: input.nextDate } : {}), ...(input.nextStage ? { nextStage: input.nextStage } : {}) };
  const tell = async (id: string) => {
    if ((update.stage || update.nextDate) && !draftProblem(update)) await caseDiary.add(ownerId, id, update, by);
  };

  // checked: the caller already looked in the court records and didn't find it.
  const court = cnr && !opts.checked ? await caseService.get(cnr).catch(() => null) : null;
  if (court && cnr) {
    const r = court.record;
    const title = `${r.petitioners[0]?.name ?? ""} vs ${r.respondents[0]?.name ?? ""}`;
    // One wrong digit in a CNR is someone else's real case: theirs only if the names agree.
    if (partiesAgree({ petitioner, respondent }, r) === false) return { mismatch: true, cnr, courtTitle: title, court: r.court.name };
    await caseFile.record(ownerId, { cnr, title, court: r.court.name, nextDate: r.nextHearing?.date, source: source === "paper" ? "paper" : "court" });
    await tell(cnr);
    await afterChange(ownerId, cnr);
    return { cnr, inCourtRecords: true, title, court: r.court.name };
  }

  const est = cnr ? establishmentFor(cnr) : undefined;
  const courtName = clean(input.court) ?? est?.name ?? clean(input.district) ?? "";
  // The same paper sent again finds the same case (kept per person, so the id needn't be).
  const id = cnr ?? `PAPER-${crypto.createHash("sha1").update(`${petitioner}|${respondent}|${courtName}`.toLowerCase()).digest("hex").slice(0, 10).toUpperCase()}`;
  const record: CaseRecord = {
    cnr: id,
    caseType: { label: clean(input.caseType, 60) ?? "", family: input.family ?? "other" },
    ...(clean(input.caseNumber, 40) ? { caseNumber: clean(input.caseNumber, 40) } : {}),
    court: { name: courtName, district: clean(input.district) ?? est?.district ?? "", state: clean(input.state) ?? "", ...(est ? { local: est.local, districtLocal: est.districtLocal } : {}) },
    petitioners: [{ name: petitioner ?? "" }],
    respondents: [{ name: respondent ?? "" }],
    status: { disposed: false },
    hearings: [],
    orders: [],
    source: { kind: "mine", provider: source, observedAt: new Date().toISOString() },
  };
  await myCases.put(ownerId, record, source);
  const title = petitioner && respondent ? `${petitioner} vs ${respondent}` : id;
  await caseFile.record(ownerId, { cnr: id, title, court: courtName || undefined, nextDate: input.nextDate, source: source === "paper" ? "paper" : "said" });
  await tell(id);
  await afterChange(ownerId, id);
  return { cnr: id, inCourtRecords: false, title, ...(courtName ? { court: courtName } : {}) };
}

/** Forget a case: their file entry, their updates, their own copy, and their reminders for it. */
export async function forgetCase(ownerId: string, cnr: string): Promise<void> {
  await caseFile.remove(ownerId, cnr);
  await caseDiary.removeCase(ownerId, cnr);
  await myCases.remove(ownerId, cnr);
}
