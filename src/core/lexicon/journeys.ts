// Case journeys. Every kind of case moves through a known path; placing a
// case on its path lets Tareekh say "your case is at step 5 of 8: evidence"
// and show where it goes next. Side stages (adjournment, bail, mediation, an
// interim application) do not move the case, so the position comes from the
// last stage that does.

import type { CaseFamily, CaseRecord, StageCode } from "@/core/domain/types";
import { isSideStage } from "@/core/lexicon/stages";

export type JourneyStep = { stage: StageCode; also?: StageCode[] };

export const JOURNEYS: Record<CaseFamily, JourneyStep[]> = {
  civil: [
    { stage: "filing" },
    { stage: "notice", also: ["appearance"] },
    { stage: "written_statement", also: ["reply"] },
    { stage: "issues" },
    { stage: "plaintiff_evidence", also: ["evidence"] },
    { stage: "defendant_evidence" },
    { stage: "arguments" },
    { stage: "judgment", also: ["orders", "disposed"] },
  ],
  criminal: [
    { stage: "cognizance", also: ["filing"] },
    { stage: "appearance", also: ["notice"] },
    { stage: "charge", also: ["plea"] },
    { stage: "prosecution_evidence", also: ["evidence"] },
    { stage: "accused_statement" },
    { stage: "defence_evidence" },
    { stage: "arguments" },
    { stage: "judgment", also: ["orders", "disposed"] },
  ],
  cheque: [
    { stage: "filing", also: ["cognizance"] },
    { stage: "notice", also: ["appearance"] },
    { stage: "plea", also: ["charge"] },
    { stage: "prosecution_evidence", also: ["evidence", "plaintiff_evidence"] },
    { stage: "accused_statement" },
    { stage: "defence_evidence" },
    { stage: "arguments" },
    { stage: "judgment", also: ["orders", "disposed"] },
  ],
  family: [
    { stage: "filing" },
    { stage: "notice", also: ["appearance"] },
    { stage: "reply", also: ["written_statement"] },
    { stage: "evidence", also: ["plaintiff_evidence", "defendant_evidence"] },
    { stage: "arguments" },
    { stage: "judgment", also: ["orders", "disposed"] },
  ],
  motor: [
    { stage: "filing" },
    { stage: "notice", also: ["appearance"] },
    { stage: "reply", also: ["written_statement"] },
    { stage: "issues" },
    { stage: "evidence", also: ["plaintiff_evidence", "defendant_evidence"] },
    { stage: "arguments" },
    { stage: "judgment", also: ["orders", "disposed"] },
  ],
  other: [
    { stage: "filing" },
    { stage: "notice", also: ["appearance"] },
    { stage: "reply", also: ["written_statement"] },
    { stage: "evidence", also: ["plaintiff_evidence", "defendant_evidence", "prosecution_evidence", "defence_evidence"] },
    { stage: "arguments" },
    { stage: "judgment", also: ["orders", "disposed"] },
  ],
};

export type JourneyPosition = {
  family: CaseFamily;
  steps: JourneyStep[];
  /** Index of the current step (0-based). */
  index: number;
  /** Stage the case is at, after skipping side stages. */
  current: StageCode;
  /** Side stage that applies right now, if any (e.g. the next date is for mediation). */
  detour?: StageCode;
  done: boolean;
};

export function stepIndex(steps: JourneyStep[], stage: StageCode): number {
  return steps.findIndex((s) => s.stage === stage || s.also?.includes(stage));
}

/** Place a case on its journey. */
export function journeyPosition(record: CaseRecord): JourneyPosition {
  const family = record.caseType.family;
  const steps = JOURNEYS[family];
  if (record.status.disposed) {
    return { family, steps, index: steps.length - 1, current: "disposed", done: true };
  }
  // Most recent first: the next hearing's purpose, then past hearings.
  const timeline: StageCode[] = [
    ...(record.nextHearing ? [record.nextHearing.stage] : []),
    ...[...record.hearings].reverse().map((h) => h.stage),
  ];
  const detour = timeline[0] && isSideStage(timeline[0]) ? timeline[0] : undefined;
  // The most recent stage that sits on the journey is where the case is
  // (the next date's purpose counts as "current").
  let index = -1;
  let current: StageCode = steps[0].stage;
  for (const stage of timeline) {
    if (isSideStage(stage)) continue;
    const i = stepIndex(steps, stage);
    if (i >= 0) {
      index = i;
      current = stage;
      break;
    }
  }
  return { family, steps, index: Math.max(0, index), current, detour, done: false };
}
