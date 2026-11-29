// How long each step of a case usually takes, from the hearing histories of
// cases Tareekh has seen (live records, kept up to date by Case Watch).
//
// For every case, its history is split into episodes on its journey: an
// episode starts at the first hearing listed for a step and ends at the
// first hearing of a later step (or the decision date). Only finished
// episodes count. The figure reported is the median, per court and kind of
// case, and only when enough cases back it; otherwise across all courts;
// otherwise nothing. It describes the process, never the outcome.
//
// Pure: no I/O.

import type { CaseFamily, CaseRecord, StageCode } from "@/core/domain/types";
import { JOURNEYS, journeyPosition, stepIndex } from "@/core/lexicon/journeys";
import { isSideStage } from "@/core/lexicon/stages";
import { daysBetween } from "@/core/speech/format";

/** "court prefix|family|step stage" → days each finished episode took (court prefix "*" = all courts). */
export type DurationStats = Map<string, number[]>;

export type Typical = { days: number; cases: number; scope: "court" | "all" };

const key = (prefix: string, family: CaseFamily, stage: StageCode) => `${prefix}|${family}|${stage}`;

/** Days spent on each journey step, for one case. */
export function episodes(record: CaseRecord): { stage: StageCode; days: number }[] {
  const steps = JOURNEYS[record.caseType.family];
  const hearings = [...record.hearings].sort((a, b) => a.date.localeCompare(b.date));
  const out: { stage: StageCode; days: number }[] = [];
  let current = -1;
  let start = "";
  const close = (end: string) => {
    if (current < 0) return;
    const days = daysBetween(start, end);
    if (days > 0) out.push({ stage: steps[current].stage, days });
  };
  for (const h of hearings) {
    if (isSideStage(h.stage)) continue;
    const i = stepIndex(steps, h.stage);
    if (i <= current) continue; // same step, or a step back: the episode goes on
    close(h.date);
    current = i;
    start = h.date;
  }
  // The last step ends when the case is decided (the judgment step itself is not timed).
  if (record.status.disposed && record.status.decisionDate && current < steps.length - 1) close(record.status.decisionDate);
  return out;
}

export function collectDurations(records: CaseRecord[]): DurationStats {
  const stats: DurationStats = new Map();
  const add = (k: string, d: number) => {
    const list = stats.get(k);
    if (list) list.push(d);
    else stats.set(k, [d]);
  };
  for (const r of records) {
    const prefix = r.cnr.slice(0, 6).toUpperCase();
    for (const e of episodes(r)) {
      add(key(prefix, r.caseType.family, e.stage), e.days);
      add(key("*", r.caseType.family, e.stage), e.days);
    }
  }
  return stats;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

/** How long the step this case is on usually takes, or undefined when too few cases back it. */
export function typicalDuration(stats: DurationStats, record: CaseRecord, minCases = 5): Typical | undefined {
  const pos = journeyPosition(record);
  if (pos.done) return undefined;
  const stage = pos.steps[pos.index].stage;
  const court = stats.get(key(record.cnr.slice(0, 6).toUpperCase(), record.caseType.family, stage)) ?? [];
  if (court.length >= minCases) return { days: median(court), cases: court.length, scope: "court" };
  const all = stats.get(key("*", record.caseType.family, stage)) ?? [];
  if (all.length >= minCases) return { days: median(all), cases: all.length, scope: "all" };
  return undefined;
}

/** Weeks under two months, months after; never less than one. */
export function span(days: number): { unit: "weeks" | "months"; n: number } {
  return days < 60 ? { unit: "weeks", n: Math.max(1, Math.round(days / 7)) } : { unit: "months", n: Math.max(2, Math.round(days / 30)) };
}
