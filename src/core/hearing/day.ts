// Hearing-day help: which courtroom, roughly when the case comes up, and
// what to bring. Courts publish no timetable, so the time is only ever a
// rough slot taken from the case's place in the day's list (when a source
// gives it), and the advice is always "reach by 10 in the morning".
//
// Pure: no I/O. Phrases for every language are in ./phrases.ts.

import type { CaseRecord, StageCode } from "@/core/domain/types";

/** Where in the day the case is likely to be called, from its list number. */
export type Slot = "early" | "morning" | "afternoon";
/** One stage-specific tip on top of the basic "what to bring". */
export type Tip = "evidence" | "presence" | "settle" | "decision";

export type HearingDayPlan = {
  date: string;
  room?: string;
  item?: number;
  slot?: Slot;
  tip?: Tip;
};

const TIPS: Partial<Record<StageCode, Tip>> = {
  plaintiff_evidence: "evidence",
  defendant_evidence: "evidence",
  prosecution_evidence: "evidence",
  defence_evidence: "evidence",
  evidence: "evidence",
  appearance: "presence",
  notice: "presence",
  plea: "presence",
  charge: "presence",
  accused_statement: "presence",
  cognizance: "presence",
  bail: "presence",
  mediation: "settle",
  lok_adalat: "settle",
  arguments: "decision",
  judgment: "decision",
  orders: "decision",
};

/**
 * District courts sit about 10:30–1:30 and 2:30–4:30 and take a few minutes
 * per routine listing, so the first ~15 items are usually reached in the
 * first hour and items past ~40 often after lunch. Deliberately coarse.
 */
export function slotFor(item: number): Slot {
  if (item <= 15) return "early";
  if (item <= 40) return "morning";
  return "afternoon";
}

export function hearingDayPlan(record: CaseRecord): HearingDayPlan | undefined {
  const next = record.nextHearing;
  if (!next || record.status.disposed) return undefined;
  const item = next.item && next.item > 0 ? next.item : undefined;
  return {
    date: next.date,
    room: record.court.courtNumber,
    item,
    slot: item ? slotFor(item) : undefined,
    tip: TIPS[next.stage],
  };
}
