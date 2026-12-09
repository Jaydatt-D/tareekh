// The view model of a case for screens: everything the answer card, the
// case page and the console show, in the person's language, built from the
// same ledger the spoken answer uses.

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
  next?: { date: string; label: string; weekday: string; relative: string; daysAway: number; what: string; purposeRaw: string };
  last?: { date: string; label: string; what: string; purposeRaw: string };
  journey: { steps: { stage: StageCode; name: string; means: string }[]; index: number; done: boolean; detour?: string; typical?: string };
  disposed?: { date?: string; label?: string; nature?: string };
  latestOrder?: { date: string; label: string; text: string; plain?: string };
  /** Hearing-day help: courtroom, rough time, what to bring. */
  hearingDay?: { title: string; lines: string[]; ask: string };
  timeline: { date: string; label: string; purposeRaw: string; stageName: string; business?: string; future?: boolean }[];
  stats: { daysPending?: number; hearings: number };
  source: { kind: CaseRecord["source"]["kind"]; provider: string; observedAt: string };
  outdated: boolean;
  facts: { id: string; key: string; spoken: string; source: string }[];
};

export async function caseCard(record: CaseRecord, lang: Lang, opts: { outdated?: boolean; now?: Date } = {}): Promise<CaseCard> {
  const pl = phraseLang(lang);
  const now = opts.now ?? new Date();
  const today = todayIst(now);
  const pos = journeyPosition(record);
  const last = [...record.hearings].reverse().find((h) => h.date <= today);
  const ledger = buildLedger(record, pl, now);
  const order = record.orders.at(-1);
  const petitioner = partyName(record.petitioners[0], pl);
  const respondent = partyName(record.respondents[0], pl);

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
          }
        : undefined,
    last: last ? { date: last.date, label: shortDate(last.date, pl), what: stageText(last.stage, pl).last, purposeRaw: last.purposeRaw } : undefined,
    journey: {
      steps: pos.steps.map((s) => ({ stage: s.stage, name: stageText(s.stage, pl).name, means: stageText(s.stage, pl).means })),
      index: pos.index,
      done: pos.done,
      detour: pos.detour ? stageText(pos.detour, pl).name : undefined,
      // Only when enough finished cases back it; the card never says "not enough data".
      typical: durationSentence(record, pl, await insights.typical(record)),
    },
    disposed: record.status.disposed
      ? { date: record.status.decisionDate, label: record.status.decisionDate ? shortDate(record.status.decisionDate, pl) : undefined, nature: record.status.nature }
      : undefined,
    hearingDay: hearingDay(record, pl),
    latestOrder: order?.text ? { date: order.date, label: shortDate(order.date, pl), text: order.text, plain: plainOrder(order.text, pl) } : undefined,
    timeline: [
      ...record.hearings.map((h) => ({ date: h.date, label: shortDate(h.date, pl), purposeRaw: h.purposeRaw, stageName: stageText(h.stage, pl).name, business: h.business })),
      ...(record.nextHearing && !record.status.disposed
        ? [{ date: record.nextHearing.date, label: shortDate(record.nextHearing.date, pl), purposeRaw: record.nextHearing.purposeRaw, stageName: stageText(record.nextHearing.stage, pl).name, future: true }]
        : []),
    ].sort((a, b) => b.date.localeCompare(a.date)),
    stats: {
      daysPending: record.filedOn && !record.status.disposed ? daysBetween(record.filedOn, today) : undefined,
      hearings: record.hearings.length,
    },
    source: { ...record.source },
    outdated: Boolean(opts.outdated),
    facts: ledger.facts.map((f) => ({ id: f.id, key: f.key, spoken: f.spoken, source: f.source })),
  };
}
