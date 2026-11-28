// Plain-language summary of a case. Claude writes it when its key is set;
// otherwise a fixed template in the user's language is filled from the
// structured record. Both explain only and never advise.

import { explain as llmExplain } from "@/server/llm";
import { formatDate, phrases, type Lang } from "@/lib/i18n/languages";
import { localNames, type CaseRecord } from "@/server/data/sample-cases";

export function templateSummary(record: CaseRecord, lang: Lang): string {
  const p = phrases(lang);
  const names = localNames(record, lang);
  const parts: string[] = [];
  const last = record.hearings[record.hearings.length - 1];
  if (record.status === "disposed") {
    parts.push(p.disposed(formatDate(last?.date ?? record.filingDate, lang)));
    return parts.join(" ");
  }
  if (record.nextHearing) parts.push(p.next(formatDate(record.nextHearing.date, lang), names.court));
  else parts.push(p.noNextDate);
  if (last) parts.push(p.last(formatDate(last.date, lang), p.purposes[last.purpose].last));
  if (record.nextHearing) parts.push(p.nextWhat(p.purposes[record.nextHearing.purpose].next));
  return parts.join(" ");
}

export async function summarize(
  record: CaseRecord,
  lang: Lang,
  outdated: boolean,
): Promise<{ text: string; by: "llm" | "template" }> {
  const fromLlm = await llmExplain(record, lang, outdated);
  if (fromLlm) return { text: fromLlm, by: "llm" };
  return { text: templateSummary(record, lang), by: "template" };
}
