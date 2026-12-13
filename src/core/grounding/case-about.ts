// "What this case is about", from the record alone: who brought it against
// whom and where, what kind of case it is, the law it is filed under, how far
// it has come. Nothing is guessed: a line whose fact is missing is left out.

import type { CaseRecord, Lang } from "@/core/domain/types";
import { ABOUT_WORDS } from "@/core/i18n/about-words";
import { phraseLang } from "@/core/i18n/languages";
import { stageText } from "@/core/lexicon/stages";
import { longDate } from "@/core/speech/format";
import { courtName } from "./ledger";

const name = (p: CaseRecord["petitioners"][number] | undefined, lang: Lang) => (p ? (p.local?.[lang] ?? p.name).trim() : "");

/** The law as the record names it: "IPC 420, 406", "NI Act 138". At most four. */
export function actsLine(record: CaseRecord): string {
  const byAct = new Map<string, string[]>();
  for (const a of record.acts ?? []) {
    const act = a.act.trim();
    if (!act) continue;
    const list = byAct.get(act) ?? [];
    if (a.section?.trim() && !list.includes(a.section.trim())) list.push(a.section.trim());
    byAct.set(act, list);
  }
  return [...byAct]
    .slice(0, 4)
    .map(([act, sections]) => (sections.length ? `${act} ${sections.slice(0, 4).join(", ")}` : act))
    .join("; ");
}

/** stage: false where the page already shows the current step. */
export function aboutCase(record: CaseRecord, lang: Lang, opts: { own?: boolean; stage?: boolean } = {}): string[] {
  const w = ABOUT_WORDS[lang] ?? ABOUT_WORDS.en;
  const pl = phraseLang(lang);
  const p = name(record.petitioners[0], lang);
  const r = name(record.respondents[0], lang);
  const lines: string[] = [];
  if (p && r) lines.push(w.brought(p, r, courtName(record, lang)));
  if (record.filedOn) lines.push(w.filed(longDate(record.filedOn, lang)));
  const kind = w.family[record.caseType.family];
  if (kind) lines.push(kind);
  const acts = actsLine(record);
  if (acts) lines.push(w.under(acts));
  const held = record.hearings.length;
  if (held > 0) lines.push(w.hearings(held));
  if (record.status.disposed) {
    if (record.status.decisionDate) lines.push(w.decided(longDate(record.status.decisionDate, lang)));
  } else if (record.nextHearing && opts.stage !== false) {
    const s = stageText(record.nextHearing.stage, pl);
    lines.push(w.now(s.name, s.means));
  }
  if (opts.own) lines.push(w.added);
  return lines;
}
