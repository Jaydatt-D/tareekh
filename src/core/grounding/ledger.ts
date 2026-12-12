// The Fact Ledger: every fact Tareekh may say about a case, typed, with where
// it came from. Replies are composed only from these facts, and the Fact
// Guard checks every spoken date and number against them.

import type { CaseRecord, Lang, StageCode } from "@/core/domain/types";
import { journeyPosition } from "@/core/lexicon/journeys";
import { stageText } from "@/core/lexicon/stages";
import { phraseLang } from "@/core/i18n/languages";
import { localizeCourtName } from "@/core/lexicon/court-names";
import { spokenCnr } from "@/core/cnr/cnr";
import { daysBetween, shortDate, spokenNextDate, todayIst } from "@/core/speech/format";

export type FactKey =
  | "court"
  | "parties"
  | "case_type"
  | "next_date"
  | "next_purpose"
  | "last_date"
  | "last_purpose"
  | "stage"
  | "journey_step"
  | "disposed"
  | "decision_date"
  | "days_pending"
  | "hearings_count"
  | "latest_order"
  | "judge"
  | "court_number"
  | "case_number"
  | "filed_on"
  | "advocates"
  | "cnr";

export type Fact = {
  id: string;
  key: FactKey;
  /** Machine value (ISO date, stage code, number…). */
  value: string | number | boolean;
  /** How the fact is said in the reply language. */
  spoken: string;
  /** Field of the record it came from, for provenance. */
  source: string;
};

export type Ledger = { cnr: string; lang: Lang; facts: Fact[]; observedAt: string; sourceKind: CaseRecord["source"]["kind"] };

export function courtName(record: CaseRecord, lang: Lang): string {
  const local = record.court.local?.[lang] ?? record.court.local?.[phraseLang(lang)];
  if (local) return local;
  // Not one of the hand-written courts: its type in the spoken language.
  if (lang !== "en") return localizeCourtName(record.court.name, lang, record.court);
  return record.court.local?.en ?? record.court.name;
}

/** The judge as the record names them (usually a designation), in the spoken language. */
export function judgeName(record: CaseRecord, lang: Lang): string | undefined {
  const judge = record.court.judge ?? [...record.hearings].reverse().find((h) => h.judge)?.judge;
  return judge ? localizeCourtName(judge, lang, record.court) : undefined;
}

/** "Sanjay Kumar Sinha" for "Ramesh Kumar", each side's lawyer in the record. */
export function advocatesOf(record: CaseRecord, lang: Lang): { party: string; advocate: string }[] {
  return [...record.petitioners.slice(0, 1), ...record.respondents.slice(0, 1)]
    .filter((p) => p.advocate?.trim())
    .map((p) => ({ party: partyName(p, lang), advocate: p.advocate!.trim() }));
}

export function partyName(p: CaseRecord["petitioners"][number] | undefined, lang: Lang): string {
  if (!p) return "";
  return p.local?.[lang] ?? p.local?.[phraseLang(lang)] ?? p.name;
}

export function buildLedger(record: CaseRecord, lang: Lang, now: Date = new Date()): Ledger {
  const pl = phraseLang(lang);
  const facts: Fact[] = [];
  const add = (key: FactKey, value: Fact["value"], spoken: string, source: string) =>
    facts.push({ id: `f${facts.length + 1}`, key, value, spoken, source });

  add("court", record.court.name, courtName(record, lang), "court.name");
  add(
    "parties",
    `${record.petitioners[0]?.name ?? ""} vs ${record.respondents[0]?.name ?? ""}`,
    `${partyName(record.petitioners[0], lang)} – ${partyName(record.respondents[0], lang)}`,
    "parties",
  );
  add("case_type", record.caseType.label, record.caseType.label, "caseType.label");
  // What the record says about where and before whom: answered when asked.
  const judge = judgeName(record, lang);
  if (judge) add("judge", record.court.judge ?? judge, judge, "court.judge");
  if (record.court.courtNumber) add("court_number", record.court.courtNumber, record.court.courtNumber, "court.courtNumber");
  add("cnr", record.cnr, spokenCnr(record.cnr), "cnr");
  if (record.caseNumber) add("case_number", record.caseNumber, record.caseNumber, "caseNumber");
  if (record.filedOn) add("filed_on", record.filedOn, shortDate(record.filedOn, lang, now), "filedOn");
  const advocates = advocatesOf(record, lang);
  if (advocates.length) add("advocates", advocates.map((a) => a.advocate).join(", "), advocates.map((a) => `${a.advocate} (${a.party})`).join(", "), "parties[].advocate");

  if (record.status.disposed) {
    add("disposed", true, stageText("disposed", pl).name, "status.disposed");
    if (record.status.decisionDate) add("decision_date", record.status.decisionDate, shortDate(record.status.decisionDate, lang), "status.decisionDate");
  } else if (record.nextHearing) {
    add("next_date", record.nextHearing.date, spokenNextDate(record.nextHearing.date, lang, now), "nextHearing.date");
    add("next_purpose", record.nextHearing.stage, stageText(record.nextHearing.stage, pl).next, "nextHearing.purposeRaw");
  }

  const last = [...record.hearings].reverse().find((h) => h.date <= todayIst(now));
  if (last) {
    add("last_date", last.date, shortDate(last.date, lang), "hearings[-1].date");
    add("last_purpose", last.stage, stageText(last.stage, pl).last, "hearings[-1].purposeRaw");
  }

  const pos = journeyPosition(record);
  const stage: StageCode = pos.done ? "disposed" : pos.steps[pos.index].stage;
  add("stage", stage, stageText(stage, pl).name, "journey");
  add("journey_step", pos.index + 1, `${pos.index + 1}/${pos.steps.length}`, "journey");

  if (record.filedOn) {
    const days = daysBetween(record.filedOn, todayIst(now));
    if (days > 0) add("days_pending", days, String(days), "filedOn");
  }
  add("hearings_count", record.hearings.length, String(record.hearings.length), "hearings.length");
  const order = record.orders.at(-1);
  if (order?.text) add("latest_order", order.date, order.text, "orders[-1]");

  return { cnr: record.cnr, lang, facts, observedAt: record.source.observedAt, sourceKind: record.source.kind };
}

export function fact(ledger: Ledger, key: FactKey): Fact | undefined {
  return ledger.facts.find((f) => f.key === key);
}
