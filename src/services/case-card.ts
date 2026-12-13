// The view model of a case for screens: everything the answer card, the
// case page and the console show, in the person's language, built from the
// same ledger the spoken answer uses.

import { MORE } from "@/core/diary/words-more";
import { LAWYER_WORDS } from "@/core/i18n/lawyer-words";
import { cases } from "@/platform/repositories/cases";
import type { CaseRecord, Lang, StageCode } from "@/core/domain/types";
import { buildLedger, courtName, partyName } from "@/core/grounding/ledger";
import { displayCnr } from "@/core/cnr/cnr";
import { phraseLang } from "@/core/i18n/languages";
import { journeyPosition } from "@/core/lexicon/journeys";
import { stageText } from "@/core/lexicon/stages";
import { composeOrderText, hearingDayLines } from "@/core/grounding/templates";
import { HEARING_DAY } from "@/core/hearing/phrases";
import { durationSentence } from "@/core/grounding/templates";
import { insights } from "@/services/insights-service";
import { withDiary, type DiaryEntry } from "@/core/diary/overlay";

function hearingDay(record: CaseRecord, lang: Lang): CaseCard["hearingDay"] {
  const lines = hearingDayLines(record, lang);
  return lines ? { title: HEARING_DAY[lang].label, lines, ask: HEARING_DAY[lang].say } : undefined;
}

/** The order in plain words, when the Order Reader recognises it. */
function plainOrder(text: string, lang: Lang): string | undefined {
  const out = composeOrderText(text, lang, undefined, { dateKnown: true });
  return out.recognised ? out.text : undefined;
}
import { daysBetween, relativeDay, shortDate, todayIst, weekday } from "@/core/speech/format";

export type CaseCard = {
  cnr: string;
  displayCnr: string;
  title: string;
  petitioner: string;
  respondent: string;
  court: string;
  courtOfficial: string;
  judge?: string;
  district: string;
  state: string;
  caseType: string;
  caseNumber?: string;
  family: CaseRecord["caseType"]["family"];
  /** by: "you" when the date is one the person told us and the court record doesn't show yet. */
  next?: { date: string; label: string; weekday: string; relative: string; daysAway: number; what: string; purposeRaw: string; by: "court" | "you"; movedFrom?: { date: string; label: string } };
  last?: { date: string; label: string; what: string; purposeRaw: string; by?: "you" };
  /** The person's next date is shown; the court record shows this other one. */
  conflict?: { court: string; you: string };
  /** The person told us the case was decided (and how). */
  decidedByYou?: boolean;
  /** A case the person added themselves: not in the court records we reach. */
  addedByYou?: boolean;
  /** index: where the case is, counting the person's updates; courtIndex: by the court record alone. */
  journey: { steps: { stage: StageCode; name: string; means: string }[]; index: number; courtIndex: number; byYou: boolean; done: boolean; detour?: string; typical?: string };
  disposed?: { date?: string; label?: string; nature?: string; byYou?: boolean };
  latestOrder?: { date: string; label: string; text: string; plain?: string };
  /** The court's orders on record, newest first (the case page's Papers). */
  papers: { date: string; label: string; kind: "interim" | "final"; text?: string }[];
  /** Hearing-day help: courtroom, rough time, what to bring. */
  hearingDay?: { title: string; lines: string[]; ask: string };
  /** Newest first. by: "you" for days only the person's diary has; gapDays: days since the date before. */
  timeline: { date: string; label: string; purposeRaw: string; stage: StageCode; stageName: string; means: string; business?: string; future?: boolean; by?: "you"; note?: string; entryId?: number; gapDays?: number; moved?: boolean; from?: string }[];
  /** What a person can say happened at a hearing: this case's route, and an adjournment. */
  updateStages: { stage: StageCode; name: string; also?: StageCode[] }[];
  /** The person's diary for this case, newest first. */
  diary: { id: number; happenedOn: string; label: string; stage?: StageCode; stageName?: string; nextDate?: string; nextLabel?: string; nextStage?: StageCode; note?: string; outcome?: DiaryEntry["outcome"]; noNext?: boolean; by: DiaryEntry["by"] }[];
  stats: { daysPending?: number; hearings: number };
  source: { kind: CaseRecord["source"]["kind"]; provider: string; observedAt: string };
  outdated: boolean;
  facts: { id: string; key: string; spoken: string; source: string }[];
};

/**
 * The card. With diary entries, the person's own updates are applied to the
 * court record (see core/diary/overlay): the newest information wins, marked
 * as theirs, and a different court date is named beside it. The facts are
 * the case as the person knows it, the same ones the spoken answer uses.
 */
export async function caseCard(record: CaseRecord, lang: Lang, opts: { outdated?: boolean; now?: Date; diary?: DiaryEntry[]; movedFrom?: string } = {}): Promise<CaseCard> {
  const pl = phraseLang(lang);
  const now = opts.now ?? new Date();
  const today = todayIst(now);
  const court = record;
  const view = withDiary(court, opts.diary ?? [], now);
  record = view.record;
  const pos = journeyPosition(record);
  const last = [...record.hearings].reverse().find((h) => h.date <= today);
  const ledger = buildLedger(record, pl, now);
  const order = record.orders.at(-1);
  const petitioner = partyName(record.petitioners[0], pl);
  const respondent = partyName(record.respondents[0], pl);
  // The court's next date replaced an earlier one (Case Watch or a fresh lookup saw it move).
  const nh = record.nextHearing;
  const from = opts.movedFrom ?? (nh && court.source.kind !== "mine" ? await movedAwayFrom(court.cnr, nh.date) : undefined);
  const movedFrom =
    from && nh && nh.by !== "you" && !record.status.disposed && from !== nh.date && !record.hearings.some((h) => h.date === from) ? from : undefined;

  return {
    cnr: record.cnr,
    displayCnr: displayCnr(record.cnr),
    title: `${petitioner} – ${respondent}`,
    petitioner,
    respondent,
    court: courtName(record, pl),
    courtOfficial: record.court.name,
    judge: record.court.judge,
    district: record.court.districtLocal?.[pl] ?? record.court.district,
    state: record.court.state,
    caseType: record.caseType.label,
    caseNumber: record.caseNumber,
    family: record.caseType.family,
    next:
      record.nextHearing && !record.status.disposed
        ? {
            date: record.nextHearing.date,
            label: shortDate(record.nextHearing.date, pl),
            weekday: weekday(record.nextHearing.date, pl),
            relative: relativeDay(record.nextHearing.date, pl, now),
            daysAway: daysBetween(today, record.nextHearing.date),
            what: stageText(record.nextHearing.stage, pl).next,
            purposeRaw: record.nextHearing.purposeRaw,
            by: record.nextHearing.by === "you" ? "you" : "court",
            ...(movedFrom ? { movedFrom: { date: movedFrom, label: shortDate(movedFrom, pl) } } : {}),
          }
        : undefined,
    last: last ? { date: last.date, label: shortDate(last.date, pl), what: stageText(last.stage, pl).last, purposeRaw: last.purposeRaw, ...(last.by ? { by: last.by } : {}) } : undefined,
    conflict: view.conflict ? { court: shortDate(view.conflict.court, pl), you: shortDate(view.conflict.you, pl) } : undefined,
    ...(view.decidedBy ? { decidedByYou: true } : {}),
    ...(court.source.kind === "mine" ? { addedByYou: true } : {}),
    journey: {
      steps: pos.steps.map((s) => ({ stage: s.stage, name: stageText(s.stage, pl).name, means: stageText(s.stage, pl).means })),
      index: view.index,
      courtIndex: view.courtIndex,
      byYou: view.indexByYou,
      done: pos.done,
      // A date the person told us, with no purpose said, is not a detour.
      detour: pos.detour && !(record.nextHearing?.by === "you" && pos.detour === "misc") ? stageText(pos.detour, pl).name : undefined,
      // Only when enough finished cases back it; the card never says "not enough data".
      typical: durationSentence(record, pl, await insights.typical(record)),
    },
    disposed: record.status.disposed
      ? { date: record.status.decisionDate, label: record.status.decisionDate ? shortDate(record.status.decisionDate, pl) : undefined, nature: record.status.nature, ...(view.decidedBy ? { byYou: true } : {}) }
      : undefined,
    hearingDay: hearingDay(record, pl),
    papers: [...record.orders].reverse().map((o) => ({ date: o.date, label: shortDate(o.date, pl), kind: o.kind, ...(o.text ? { text: o.text } : {}) })),
    latestOrder: order?.text ? { date: order.date, label: shortDate(order.date, pl), text: order.text, plain: plainOrder(order.text, pl) } : undefined,
    timeline: timeline(record, pl, movedFrom),
    // "also": other names for the same step ("evidence" is the plaintiff's
    // evidence in a civil suit), so words read as "gawahi" land on the step.
    updateStages: [...pos.steps, { stage: "adjourned" as StageCode }].map((s) => ({ stage: s.stage, name: stageText(s.stage, pl).name, ...("also" in s && s.also ? { also: s.also } : {}) })),
    diary: view.entries.map((e) => ({
      id: e.id,
      happenedOn: e.happenedOn,
      label: shortDate(e.happenedOn, pl),
      ...(e.stage ? { stageName: stageText(e.stage, pl).name } : {}),
      ...(e.nextDate ? { nextDate: e.nextDate, nextLabel: shortDate(e.nextDate, pl) } : {}),
      ...(e.note ? { note: e.note } : {}),
      ...(e.outcome ? { outcome: e.outcome } : {}),
      ...(e.noNext ? { noNext: true } : {}),
      ...(e.nextStage ? { nextStage: e.nextStage } : {}),
      ...(e.stage ? { stage: e.stage } : {}),
      by: e.by,
    })),
    stats: {
      daysPending: record.filedOn && !record.status.disposed ? daysBetween(record.filedOn, today) : undefined,
      hearings: court.hearings.length,
    },
    source: { ...record.source },
    outdated: Boolean(opts.outdated),
    facts: ledger.facts.map((f) => ({ id: f.id, key: f.key, spoken: f.spoken, source: f.source })),
  };
}

/** The date the court's next date replaced, from the latest change seen to this date. */
async function movedAwayFrom(cnr: string, next: string): Promise<string | undefined> {
  const events = await cases.events({ cnr, limit: 30 }).catch(() => []);
  const move = events.find((e) => e.type === "next_date_changed" && e.payload.to === next);
  const from = move?.payload.from;
  return typeof from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : undefined;
}

function timeline(record: CaseRecord, pl: Lang, movedFrom?: string): CaseCard["timeline"] {
  const items: CaseCard["timeline"] = [
    ...record.hearings.map((h) => ({
      date: h.date,
      label: shortDate(h.date, pl),
      purposeRaw: h.purposeRaw,
      stage: h.stage,
      stageName: stageText(h.stage, pl).name,
      means: stageText(h.stage, pl).means,
      ...(h.business ? { business: h.business } : {}),
      ...(h.by ? { by: h.by } : {}),
      ...(h.note ? { note: h.note } : {}),
      ...(h.entryId ? { entryId: h.entryId } : {}),
      ...(h.fromLawyer ? { from: LAWYER_WORDS[pl].messages } : {}),
    })),
    ...(record.nextHearing && !record.status.disposed
      ? [{
          date: record.nextHearing.date,
          label: shortDate(record.nextHearing.date, pl),
          purposeRaw: record.nextHearing.purposeRaw,
          stage: record.nextHearing.stage,
          stageName: stageText(record.nextHearing.stage, pl).name,
          means: stageText(record.nextHearing.stage, pl).means,
          future: true,
          ...(record.nextHearing.by ? { by: record.nextHearing.by } : {}),
        }]
      : []),
    // The date the court moved away from: kept, so the change is visible.
    ...(movedFrom && record.nextHearing
      ? [{ date: movedFrom, label: shortDate(movedFrom, pl), purposeRaw: "", stage: "adjourned" as StageCode, stageName: MORE[pl].dateMoved, means: MORE[pl].movedTo(shortDate(record.nextHearing.date, pl)), moved: true }]
      : []),
  ].sort((a, b) => a.date.localeCompare(b.date));
  // Days since the date before: how long the person waited each time.
  for (let i = 1; i < items.length; i++) items[i].gapDays = daysBetween(items[i - 1].date, items[i].date);
  return items.reverse();
}
