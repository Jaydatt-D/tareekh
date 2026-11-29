// "How long this step usually takes": stage-duration statistics over the
// cases Tareekh has seen. With live court data these are real histories
// (saved on every lookup and refreshed by Case Watch); in sample mode they
// are the fictional sample and sample-history cases, and say so.
// Recomputed at most every ten minutes.

import { courtData } from "@/adapters";
import { sampleCases } from "@/adapters/courts/sample-data";
import { sampleHistory } from "@/adapters/courts/sample-history";
import { config } from "@/platform/config";
import { cases } from "@/platform/repositories/cases";
import type { CaseRecord } from "@/core/domain/types";
import { collectDurations, typicalDuration, type DurationStats, type Typical } from "@/core/insights/durations";

const TTL_MS = 10 * 60 * 1000;
let cache: { at: number; stats: DurationStats; sample: boolean } | null = null;

async function load(): Promise<{ stats: DurationStats; sample: boolean }> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache;
  const live = (await cases.list({ limit: 5000 }))
    .map((s) => s.record)
    .filter((r) => r.source.kind !== "sample");
  const sample = !courtData.liveConfigured();
  const records: CaseRecord[] = sample ? [...sampleCases(), ...sampleHistory(), ...live] : live;
  cache = { at: Date.now(), stats: collectDurations(records), sample };
  return cache;
}

export const insights = {
  /** How long the step this case is on usually takes; undefined when too few cases back it. */
  async typical(record: CaseRecord): Promise<(Typical & { sample: boolean }) | undefined> {
    const { stats, sample } = await load();
    const t = typicalDuration(stats, record, config.schedule.statsMinCases);
    return t ? { ...t, sample } : undefined;
  },

  /** For tests and after bulk imports. */
  reset(): void {
    cache = null;
  },
};
