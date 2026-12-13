// The case as one person knows it: the court record (or, when the court
// records we reach don't have it, the case they added themselves), with
// their own updates applied (core/diary/overlay: the newest information
// wins, and both are shown). Every answer, card, page, the language model's
// facts and the reminders use this, so they all agree.

import { isValidCnr } from "@/core/cnr/cnr";
import type { CaseRecord, Lang } from "@/core/domain/types";
import { withDiary, type DiaryEntry, type DiaryView } from "@/core/diary/overlay";
import { MORE } from "@/core/diary/words-more";
import { composeAnswer } from "@/core/grounding/templates";
import { phraseLang } from "@/core/i18n/languages";
import { shortDate, todayIst } from "@/core/speech/format";
import { log } from "@/platform/logger";
import { caseDiary } from "@/platform/repositories/case-diary";
import { myCases, type MyCaseSource } from "@/platform/repositories/my-cases";
import { caseService } from "@/services/case-service";

const logger = log.child("my-case");

export type MyCase = {
  /** The court record, or the case they added: before their updates. */
  base: CaseRecord;
  /** With their updates applied: what Tareekh tells them. */
  record: CaseRecord;
  view: DiaryView;
  entries: DiaryEntry[];
  outdated: boolean;
  provider: string;
  /** They added it themselves (not in the court records we reach). */
  own?: MyCaseSource;
};

/** Their diary for a case; an unreadable diary is an empty one, never a failed answer. */
export async function entriesFor(ownerId: string | undefined, cnr: string): Promise<DiaryEntry[]> {
  if (!ownerId) return [];
  return caseDiary.list(ownerId, cnr).catch((err) => {
    logger.warn("diary not read", { err });
    return [];
  });
}

/** Apply a person's updates to a record already in hand. */
export async function asKnownBy(ownerId: string | undefined, base: CaseRecord): Promise<{ record: CaseRecord; view: DiaryView; entries: DiaryEntry[] }> {
  const entries = await entriesFor(ownerId, base.cnr);
  const view = withDiary(base, entries);
  return { record: view.record, view, entries };
}

/**
 * The case for this person. A real CNR is looked up in the court records
 * first; their own copy is used when the records don't have it (or for a
 * PAPER- id, which is only ever theirs). Null when neither has it.
 */
export async function myCase(ownerId: string | undefined, cnr: string, opts: { track?: boolean; fresh?: boolean; peek?: boolean; court?: boolean } = {}): Promise<MyCase | null> {
  // A case the person added themselves is theirs as they told it: eCourts is
  // asked only when they ask for it (court) or refresh it (fresh).
  if (ownerId && !opts.court && !opts.fresh) {
    const mine = await myCases.get(ownerId, cnr).catch(() => undefined);
    if (mine) {
      const { record, view, entries } = await asKnownBy(ownerId, mine.record);
      return { base: mine.record, record, view, entries, outdated: false, provider: "your own", own: mine.source };
    }
  }
  // peek: the saved copy is enough (no new court lookup when one is stored).
  const peeked = opts.peek && isValidCnr(cnr) ? await caseService.peek(cnr) : null;
  const court = peeked ? { record: peeked, outdated: false, provider: "saved" } : isValidCnr(cnr) ? await caseService.get(cnr, opts) : null;
  let base = court?.record;
  let own: MyCaseSource | undefined;
  if (!base && ownerId) {
    const mine = await myCases.get(ownerId, cnr).catch(() => undefined);
    if (mine) {
      base = mine.record;
      own = mine.source;
    }
  }
  if (!base) return null;
  const { record, view, entries } = await asKnownBy(ownerId, base);
  return { base, record, view, entries, outdated: court?.outdated ?? false, provider: court?.provider ?? "your own", ...(own ? { own } : {}) };
}

/**
 * One plain line when the court record shows a different upcoming date
 * from the one used (their newer update), so both are there to check.
 * Nothing otherwise: no "you told me" tags on every answer.
 */
export function courtLine(mc: MyCase, lang: Lang): string {
  if (mc.own) return "";
  const court = mc.base;
  const courtNext = !court.status.disposed && court.nextHearing && court.nextHearing.date >= todayIst() ? court.nextHearing.date : undefined;
  const differs = mc.view.decidedBy ? courtNext : mc.view.conflict?.court;
  return differs ? MORE[lang].courtShows(shortDate(differs, phraseLang(lang))) : "";
}

/** What Tareekh says about the case on its page (and its Listen button): with their updates. */
export function summaryFor(mc: MyCase, lang: Lang): string {
  return [composeAnswer(mc.record, lang, { outdated: mc.outdated }).text, courtLine(mc, lang)].filter(Boolean).join(" ");
}

