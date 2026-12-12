// The console's Cases table (frame C02): one row per case Tareekh has looked
// up, with its stage, next hearing, who gets reminders and where the record
// came from. Shared by the page and its CSV export so both say the same.

import { todayIst } from "@/core/speech/format";
import { journeyPosition } from "@/core/lexicon/journeys";
import { stageText } from "@/core/lexicon/stages";
import type { CaseRecord, Lang } from "@/core/domain/types";
import { cases } from "@/platform/repositories/cases";
import { subscriptions, type DeliveryChannel } from "@/platform/repositories/outbox";

export type CaseView = "all" | "tracked" | "week" | "disposed" | "nodate";

export type CaseRow = {
  record: CaseRecord;
  cnr: string;
  title: string;
  court: string;
  stage: string;
  stageKey: string;
  done: boolean;
  next?: string;
  daysLeft?: number;
  tracked: boolean;
  channel?: DeliveryChannel;
  people: number;
  langs: Lang[];
  family: boolean;
  source: string;
};

const SOURCE: Record<string, string> = { live: "eCourts", cache: "Saved copy", sample: "Sample", mine: "Added by them" };

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export async function caseRows(): Promise<CaseRow[]> {
  const [list, subs] = await Promise.all([cases.list({ limit: 1000 }), subscriptions.all()]);
  const today = todayIst();
  return list.map(({ record: r, tracked }) => {
    const pos = journeyPosition(r);
    const mine = subs.filter((s) => s.cnr === r.cnr && s.active);
    const stageKey = pos.done ? "disposed" : pos.steps[pos.index].stage;
    return {
      record: r,
      cnr: r.cnr,
      title: `${r.petitioners[0]?.name ?? "Unknown"} v. ${r.respondents[0]?.name ?? "Unknown"}`,
      court: r.court.name,
      stage: pos.done ? "Disposed" : stageText(pos.steps[pos.index].stage, "en").name,
      stageKey,
      done: pos.done || r.status.disposed,
      next: r.status.disposed ? undefined : r.nextHearing?.date,
      daysLeft: !r.status.disposed && r.nextHearing ? days(today, r.nextHearing.date) : undefined,
      tracked,
      channel: mine[0]?.channel,
      people: mine.length,
      langs: [...new Set(mine.map((s) => s.lang))],
      family: mine.some((s) => s.relation === "family"),
      source: SOURCE[r.source.kind] ?? r.source.kind,
    };
  });
}

export function filterRows(rows: CaseRow[], f: { view?: CaseView; q?: string; stage?: string; lang?: string }): CaseRow[] {
  const q = f.q?.trim().toLowerCase();
  return rows.filter((x) => {
    if (f.view === "tracked" && !x.tracked) return false;
    if (f.view === "week" && !(x.daysLeft !== undefined && x.daysLeft >= 0 && x.daysLeft <= 7)) return false;
    if (f.view === "disposed" && !x.done) return false;
    if (f.view === "nodate" && (x.done || x.next)) return false;
    if (f.stage && x.stage !== f.stage) return false;
    if (f.lang && !x.langs.includes(f.lang as Lang)) return false;
    if (q && !`${x.cnr} ${x.title} ${x.court}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

/** Disposed in the current IST month. */
export function disposedThisMonth(rows: CaseRow[]): number {
  const month = todayIst().slice(0, 7);
  return rows.filter((x) => x.done && (x.record.status.decisionDate ?? "").startsWith(month)).length;
}
