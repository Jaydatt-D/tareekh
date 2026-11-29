// FICTIONAL decided cases used only for "how long this step usually takes"
// in sample mode (no live court data configured), so that part of the demo
// has something to count. They are not searchable, and every figure built
// from them says "sample cases", just as the sample cases say "Sample data".
// With live data, only real case histories are counted.
//
// Generated deterministically: the same cases every run.

import type { CaseFamily, CaseRecord } from "@/core/domain/types";
import { classifyPurpose } from "@/core/lexicon/stages";
import { addDays, todayIst } from "@/core/speech/format";

/** Purpose text for each journey step, in court shorthand, and a typical length in days. */
const STEPS: Record<"civil" | "cheque", [purpose: string, days: number][]> = {
  civil: [
    ["Filing", 45],
    ["S/R awaited", 100],
    ["For W.S.", 130],
    ["Issues", 70],
    ["P.E.", 260],
    ["D.E.", 190],
    ["Arguments", 100],
  ],
  cheque: [
    ["Cognizance", 40],
    ["Appearance", 120],
    ["Plea u/s 251", 60],
    ["C.E.", 160],
    ["313 Cr.P.C.", 45],
    ["D.E.", 90],
    ["Arguments", 70],
  ],
};

const COURTS: { prefix: string; family: "civil" | "cheque"; count: number; pace: number }[] = [
  { prefix: "BRPT01", family: "civil", count: 8, pace: 1.2 },
  { prefix: "MHPU03", family: "cheque", count: 7, pace: 0.9 },
  { prefix: "TNCH01", family: "civil", count: 6, pace: 1.0 },
  { prefix: "KABN01", family: "civil", count: 5, pace: 1.1 },
  { prefix: "GJAH02", family: "cheque", count: 5, pace: 1.0 },
];

/** Small deterministic PRNG (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let cached: { day: string; records: CaseRecord[] } | null = null;

export function sampleHistory(now: Date = new Date()): CaseRecord[] {
  const today = todayIst(now);
  if (cached?.day === today) return cached.records;
  const records: CaseRecord[] = [];
  COURTS.forEach((court, ci) => {
    for (let i = 1; i <= court.count; i++) {
      const rand = rng(ci * 1000 + i);
      const lengths = STEPS[court.family].map(([, d]) => Math.round(d * court.pace * (0.65 + rand() * 0.8)));
      const total = lengths.reduce((a, b) => a + b, 0);
      let day = addDays(today, -(total + 30 + Math.round(rand() * 200)));
      const family: CaseFamily = court.family;
      const hearings: CaseRecord["hearings"] = [];
      STEPS[court.family].forEach(([purpose], si) => {
        hearings.push({ date: day, purposeRaw: purpose, stage: classifyPurpose(purpose, family) });
        const mid = addDays(day, Math.round(lengths[si] / 2));
        hearings.push({ date: mid, purposeRaw: "Adjourned", stage: classifyPurpose("Adjourned", family) });
        day = addDays(day, lengths[si]);
      });
      hearings.push({ date: day, purposeRaw: "Judgment", stage: classifyPurpose("Judgment", family) });
      records.push({
        cnr: `${court.prefix}9${String(i).padStart(5, "0")}2016`,
        caseType: { label: family === "cheque" ? "Criminal Case (Sec. 138 N.I. Act)" : "Original Suit", family },
        court: { name: court.prefix, district: "", state: "" },
        petitioners: [{ name: `Sample party ${ci}-${i}A` }],
        respondents: [{ name: `Sample party ${ci}-${i}B` }],
        status: { disposed: true, decisionDate: day },
        hearings,
        orders: [],
        source: { kind: "sample", provider: "sample-history", observedAt: now.toISOString() },
      });
    }
  });
  cached = { day: today, records };
  return records;
}
