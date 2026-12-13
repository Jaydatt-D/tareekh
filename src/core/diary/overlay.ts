// The case diary: what the person tells Tareekh about their own case ("aaj
// gawahi ho gayi, agli tareekh 15 January mili", "faisla ho gaya, hum jeet
// gaye"), combined with the court record into the case as they know it.
//
// The newest information wins, whoever it comes from, and both are shown:
// - The person's newest update (by the day it is about) counts, unless the
//   court record has a hearing dated after that day: then the court has
//   caught up, and its record is used.
// - When it counts, it can move the case anywhere: the next date earlier or
//   later, the step forward or back, "no next date yet", or decided (with how).
//   A later update with a next date opens a decided case again.
// - When the court record shows a different next date, it is named beside
//   the person's ("the court record shows 13 December"), never instead of it.
// Pure: no I/O, so every rule here is unit-tested.

import type { CaseRecord, Hearing, StageCode } from "@/core/domain/types";
import { journeyPosition, stepIndex } from "@/core/lexicon/journeys";
import { todayIst } from "@/core/speech/format";

export type DiaryBy = "typed" | "said" | "paper" | "lawyer";

/** How a case ended, as the person tells it. */
export const OUTCOMES = ["won", "lost", "settled", "withdrawn", "dismissed", "decided"] as const;
export type Outcome = (typeof OUTCOMES)[number];
export const isOutcome = (v: unknown): v is Outcome => typeof v === "string" && (OUTCOMES as readonly string[]).includes(v);

export type DiaryEntry = {
  id: number;
  cnr: string;
  /** When it was added (ISO timestamp). */
  createdAt: string;
  /** The day this is about, yyyy-mm-dd (usually the hearing day). */
  happenedOn: string;
  /** What happened that day, or where the case is now. */
  stage?: StageCode;
  /** The next date they were given, yyyy-mm-dd. */
  nextDate?: string;
  /** What the next date is for, if they said. */
  nextStage?: StageCode;
  /** Their own words, kept short. */
  note?: string;
  /** The case was decided that day, and how. */
  outcome?: Outcome;
  /** No next date was given (or none is fixed yet). */
  noNext?: boolean;
  by: DiaryBy;
};

/** What the person is about to add: checked and read back before it is saved. */
export type DiaryDraft = Pick<DiaryEntry, "happenedOn" | "stage" | "nextDate" | "nextStage" | "note" | "outcome" | "noNext">;

export type DiaryView = {
  /** The court record with the person's dates laid in (each marked by: "you"). */
  record: CaseRecord;
  /** Who the next date comes from. */
  nextBy?: "court" | "you";
  /** The person's next date is used; the court record shows another one. */
  conflict?: { court: string; you: string };
  /** The person told us the case was decided. */
  decidedBy?: "you";
  /** Where the court record alone puts the case on its journey. */
  courtIndex: number;
  /** Where it is with the person's updates. */
  index: number;
  /** The step comes from the person's update, not the court record. */
  indexByYou: boolean;
  /** The person's newest update counts (the court record has nothing after it). */
  youNewer: boolean;
  /** Newest first. */
  entries: DiaryEntry[];
};

const byDay = (a: DiaryEntry, b: DiaryEntry) => a.happenedOn.localeCompare(b.happenedOn) || a.createdAt.localeCompare(b.createdAt);

/** Says something about where the case is (not only a note). */
const moves = (e: DiaryDraft) => Boolean(e.stage || e.nextDate || e.outcome || e.noNext || e.nextStage);

/** Is a draft worth saving? At least one thing, and dates that make sense. */
export function draftProblem(d: DiaryDraft, now: Date = new Date()): "empty" | "future_day" | "past_next" | "bad_date" | null {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!moves(d) && !d.note?.trim()) return "empty";
  if (!iso.test(d.happenedOn) || (d.nextDate && !iso.test(d.nextDate))) return "bad_date";
  const today = todayIst(now);
  if (d.happenedOn > today) return "future_day";
  // A next date is ahead of the day it was given on.
  if (d.nextDate && d.nextDate <= d.happenedOn) return "past_next";
  return null;
}

export function withDiary(record: CaseRecord, entries: DiaryEntry[], now: Date = new Date()): DiaryView {
  const today = todayIst(now);
  const sorted = [...entries].filter((e) => e.cnr === record.cnr).sort(byDay);
  const court = journeyPosition(record);
  const view: DiaryView = {
    record,
    nextBy: record.nextHearing && !record.status.disposed ? "court" : undefined,
    courtIndex: court.index,
    index: court.index,
    indexByYou: false,
    youNewer: false,
    entries: [...sorted].reverse(),
  };
  if (!sorted.length) return view;

  // 1. The person's days, laid into the hearings. A day the court record has
  // keeps the court's words; the person's note rides along.
  const hearings: Hearing[] = record.hearings.map((h) => ({ ...h }));
  for (const e of sorted) {
    if (!e.stage && !e.note && !e.outcome) continue;
    const same = hearings.find((h) => h.date === e.happenedOn && h.by !== "you");
    if (same) {
      if (e.note) same.note = same.note ? `${same.note} · ${e.note}` : e.note;
      same.entryId ??= e.id;
      continue;
    }
    // The day it was decided reads as such ("the case was decided"), not "judgment reserved".
    const stage: StageCode = e.outcome ? "disposed" : (e.stage ?? "misc");
    hearings.push({ date: e.happenedOn, purposeRaw: e.note ?? "", stage, by: "you", note: e.note, entryId: e.id, ...(e.by === "lawyer" ? { fromLawyer: true as const } : {}) });
  }
  hearings.sort((a, b) => a.date.localeCompare(b.date));

  // 2. Does the person's newest update count? Only if the court record has
  // nothing dated after it (its last hearing, or its decision).
  const latest = [...sorted].reverse().find(moves);
  const courtDays = [...record.hearings.map((h) => h.date).filter((d) => d <= today), ...(record.status.disposed && record.status.decisionDate ? [record.status.decisionDate] : [])];
  const courtNewest = courtDays.sort().at(-1) ?? "";
  const youNewer = Boolean(latest && latest.happenedOn >= courtNewest);
  let next = record.status.disposed ? undefined : record.nextHearing;
  let status = record.status;

  if (latest && youNewer) {
    view.youNewer = true;
    if (latest.outcome) {
      status = { disposed: true, decisionDate: latest.happenedOn, nature: latest.outcome };
      next = undefined;
      view.decidedBy = "you";
    } else {
      // Anything but "decided" means the case is open.
      status = { disposed: false };
      if (latest.nextDate) {
        if (latest.nextDate >= today) next = { date: latest.nextDate, purposeRaw: "", stage: latest.nextStage ?? "misc", by: "you" };
        // Their date has passed: a later court date still ahead is the next one; else none is known.
        else next = record.nextHearing && record.nextHearing.date > latest.nextDate && record.nextHearing.date >= today ? record.nextHearing : undefined;
      } else if (latest.noNext) {
        next = undefined;
      } else {
        // Only what happened: a court date still ahead of that day stands.
        next = record.nextHearing && record.nextHearing.date > latest.happenedOn && record.nextHearing.date >= today ? record.nextHearing : undefined;
      }
      if (next && latest.nextStage && next.by !== "you") next = { ...next, stage: latest.nextStage };
    }
    view.nextBy = next ? (next.by === "you" ? "you" : "court") : undefined;
    const courtNext = record.nextHearing && !record.status.disposed && record.nextHearing.date >= today ? record.nextHearing.date : undefined;
    if (next?.by === "you" && courtNext && courtNext !== next.date) view.conflict = { court: courtNext, you: next.date };
  }

  view.record = { ...record, hearings, nextHearing: next, status };
  // Where the case is: the step the person names counts, forward or back.
  const pos = journeyPosition(view.record);
  let index = pos.index;
  if (latest && youNewer && !latest.outcome) {
    const named = [latest.nextStage, latest.stage].map((s) => (s ? stepIndex(court.steps, s) : -1)).find((i) => i >= 0);
    if (named !== undefined) index = named;
  }
  view.index = index;
  view.indexByYou = Boolean(latest && youNewer) && index !== court.index;
  return view;
}
