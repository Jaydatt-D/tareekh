// The case diary: what the person tells Tareekh about their own case ("aaj
// gawahi ho gayi, agli tareekh 15 January mili"), laid over the court record.
//
// Two sources, never silently mixed. The court record stays the authority:
// - When the court record already knows a later date than the day the person
//   reports on, the court wins. If the person was told a different date, both
//   are shown and they are asked to check with the court office.
// - When the court record has not caught up (it still shows the hearing the
//   person is reporting on, or nothing ahead), their update moves the case on:
//   the next date and the step on the journey are theirs, marked "you told us".
// Pure: no I/O, so every rule here is unit-tested.

import type { CaseRecord, Hearing, StageCode } from "@/core/domain/types";
import { journeyPosition, stepIndex } from "@/core/lexicon/journeys";
import { todayIst } from "@/core/speech/format";

export type DiaryBy = "typed" | "said" | "paper" | "lawyer";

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
  by: DiaryBy;
};

/** What the person is about to add: checked and read back before it is saved. */
export type DiaryDraft = Pick<DiaryEntry, "happenedOn" | "stage" | "nextDate" | "nextStage" | "note">;

export type DiaryView = {
  /** The court record with the person's dates laid in (each marked by: "you"). */
  record: CaseRecord;
  /** Who the next date comes from. */
  nextBy?: "court" | "you";
  /** The court record and the person disagree on the next date. */
  conflict?: { court: string; you: string };
  /** Where the court record alone puts the case on its journey. */
  courtIndex: number;
  /** Where it is with the person's updates. */
  index: number;
  /** The step comes from the person's update, not the court record. */
  indexByYou: boolean;
  /** Newest first. */
  entries: DiaryEntry[];
};

const byDay = (a: DiaryEntry, b: DiaryEntry) => a.happenedOn.localeCompare(b.happenedOn) || a.createdAt.localeCompare(b.createdAt);

/** Is a draft worth saving? At least one thing, and dates that make sense. */
export function draftProblem(d: DiaryDraft, now: Date = new Date()): "empty" | "future_day" | "past_next" | "bad_date" | null {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!d.stage && !d.nextDate && !d.note?.trim()) return "empty";
  if (!iso.test(d.happenedOn) || (d.nextDate && !iso.test(d.nextDate))) return "bad_date";
  const today = todayIst(now);
  if (d.happenedOn > today) return "future_day";
  // A next date is ahead of the day it was given on (it may be today: a case
  // "called again after lunch" is rare enough to ask about).
  if (d.nextDate && d.nextDate <= d.happenedOn) return "past_next";
  return null;
}

export function withDiary(record: CaseRecord, entries: DiaryEntry[], now: Date = new Date()): DiaryView {
  const today = todayIst(now);
  const sorted = [...entries].filter((e) => e.cnr === record.cnr).sort(byDay);
  const court = journeyPosition(record);
  const view: DiaryView = {
    record,
    nextBy: record.nextHearing ? "court" : undefined,
    courtIndex: court.index,
    index: court.index,
    indexByYou: false,
    entries: [...sorted].reverse(),
  };
  if (!sorted.length) return view;

  // 1. The person's days, laid into the hearings. A day the court record has
  // keeps the court's words; the person's note rides along.
  const hearings: Hearing[] = record.hearings.map((h) => ({ ...h }));
  for (const e of sorted) {
    if (!e.stage && !e.note) continue;
    const same = hearings.find((h) => h.date === e.happenedOn && h.by !== "you");
    if (same) {
      if (e.note) same.note = same.note ? `${same.note} · ${e.note}` : e.note;
      same.entryId ??= e.id;
      continue;
    }
    hearings.push({ date: e.happenedOn, purposeRaw: e.note ?? "", stage: e.stage ?? "misc", by: "you", note: e.note, entryId: e.id });
  }
  hearings.sort((a, b) => a.date.localeCompare(b.date));
  let next = record.nextHearing;
  // 2. The latest thing the person said about the case's progress.
  const latest = [...sorted].reverse().find((e) => e.stage || e.nextDate);

  // A decided case is decided: the person's notes show, nothing else moves.
  if (!record.status.disposed) {
    if (latest) {
      // Has the court record caught up with the day they report on?
      const courtAhead = Boolean(record.nextHearing && record.nextHearing.date > latest.happenedOn);
      if (courtAhead) {
        if (latest.nextDate && latest.nextDate !== record.nextHearing!.date && latest.nextDate >= today) {
          view.conflict = { court: record.nextHearing!.date, you: latest.nextDate };
        }
      } else if (latest.nextDate && latest.nextDate >= today) {
        next = { date: latest.nextDate, purposeRaw: "", stage: latest.nextStage ?? "misc", by: "you" };
        view.nextBy = "you";
      } else if (record.nextHearing && record.nextHearing.date <= latest.happenedOn) {
        // The court's "next" date is the day they report on, and has passed:
        // no next date is known until the court record or the person says.
        next = record.nextHearing.date >= today ? record.nextHearing : undefined;
        view.nextBy = next ? "court" : undefined;
      }
    }
  }

  view.record = { ...record, hearings, nextHearing: next };
  // Only ever forward: a person's update never moves the case back from where
  // the court record puts it (they may be describing an older day).
  const pos = journeyPosition(view.record);
  let index = pos.index;
  // The day they report on is the newest hearing anyone knows of (the court
  // record has nothing after it): the step they name counts, even when the
  // court still lists an older next date. Both dates are shown as a conflict.
  if (latest && !record.hearings.some((h) => h.date > latest.happenedOn)) {
    for (const stage of [latest.stage, latest.nextStage]) {
      if (stage) index = Math.max(index, stepIndex(court.steps, stage));
    }
  }
  if (index > court.index && !record.status.disposed) {
    view.index = index;
    view.indexByYou = true;
  }
  return view;
}
