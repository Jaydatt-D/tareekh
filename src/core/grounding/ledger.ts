// The Fact Ledger: every fact Tareekh may say about a case, typed, with where
// it came from. Replies are composed only from these facts, and the Fact
// Guard checks every spoken date and number against them.

import type { CaseRecord, Lang, StageCode } from "@/core/domain/types";
import { journeyPosition } from "@/core/lexicon/journeys";
import { stageText } from "@/core/lexicon/stages";
import { phraseLang } from "@/core/i18n/languages";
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
  | "latest_order";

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
  return record.court.local?.[lang] ?? record.court.local?.[phraseLang(lang)] ?? record.court.local?.en ?? record.court.name;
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
