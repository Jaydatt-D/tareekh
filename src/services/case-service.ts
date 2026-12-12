// Case lookup with a saved copy: live sources first (when configured), the
// last saved copy when they are unreachable, and the sample dataset as the
// free floor. Every fetch is snapshotted; Case Watch diffs snapshots into
// events.

import { courtData } from "@/adapters";
import { sampleCases } from "@/adapters/courts/sample-data";
import { config } from "@/platform/config";
import { cases, type CaseEvent } from "@/platform/repositories/cases";
import { log } from "@/platform/logger";
import type { CaseRecord } from "@/core/domain/types";

const logger = log.child("cases");

export type CaseLookup = { record: CaseRecord; outdated: boolean; provider: string };

export type CaseChange = { type: CaseEvent["type"]; payload: Record<string, unknown> };

/** What changed between two versions of the same case. */
export function diffCase(prev: CaseRecord | undefined, next: CaseRecord): CaseChange[] {
  if (!prev) return [{ type: "first_seen", payload: { nextDate: next.nextHearing?.date ?? null } }];
  const out: CaseChange[] = [];
  if (!prev.status.disposed && next.status.disposed) {
    out.push({ type: "disposed", payload: { decisionDate: next.status.decisionDate ?? null, nature: next.status.nature ?? null } });
  }
  if ((prev.nextHearing?.date ?? null) !== (next.nextHearing?.date ?? null) && !next.status.disposed) {
    out.push({ type: "next_date_changed", payload: { from: prev.nextHearing?.date ?? null, to: next.nextHearing?.date ?? null } });
  }
  const seen = new Set(prev.hearings.map((h) => `${h.date}|${h.purposeRaw}`));
  for (const h of next.hearings) if (!seen.has(`${h.date}|${h.purposeRaw}`)) out.push({ type: "new_hearing", payload: { date: h.date, purpose: h.purposeRaw, stage: h.stage } });
  const orders = new Set(prev.orders.map((o) => `${o.date}|${o.kind}|${o.number ?? ""}`));
  for (const o of next.orders) if (!orders.has(`${o.date}|${o.kind}|${o.number ?? ""}`)) out.push({ type: "new_order", payload: { date: o.date, kind: o.kind } });
  if ((prev.nextHearing?.stage ?? null) !== (next.nextHearing?.stage ?? null) && next.nextHearing) {
    out.push({ type: "stage_changed", payload: { from: prev.nextHearing?.stage ?? null, to: next.nextHearing.stage } });
  }
  return out;
}

async function save(record: CaseRecord, track: boolean): Promise<CaseChange[]> {
  const { previous, changed } = await cases.upsert(record, { track });
  if (!changed) return [];
  const changes = diffCase(previous, record);
  for (const c of changes) await cases.addEvent(record.cnr, c.type, c.payload);
  return changes;
}

export const caseService = {
  /**
   * Find a case by CNR. `fresh` skips the saved copy (used by Case Watch and
   * reminders). Returns null when no source has the case.
   */
  async get(cnr: string, opts: { fresh?: boolean; track?: boolean } = {}): Promise<(CaseLookup & { changes: CaseChange[] }) | null> {
    // A demo case is never in the court sources: answer it from the demo set at once
    // (its dates follow today), instead of waiting seconds for paid live lookups to miss.
    const demo = sampleCases().find((c) => c.cnr === cnr);
    if (demo) {
      const changes = await save(demo, Boolean(opts.track));
      return { record: demo, outdated: false, provider: "sample", changes };
    }
    const stored = await cases.get(cnr);
    // A live record read in the last few hours is reused: a repeat lookup is instant and costs nothing.
    if (!opts.fresh && stored && stored.record.source.kind === "live" && Date.now() - Date.parse(stored.record.source.observedAt) < config.courts.cacheMs) {
      if (opts.track && !stored.tracked) await cases.setTracked(cnr, true);
      return { record: stored.record, outdated: false, provider: "cache", changes: [] };
    }
    const fetched = await courtData.fetch(cnr);
    if (fetched.record) {
      const changes = await save(fetched.record, Boolean(opts.track));
      return { record: fetched.record, outdated: false, provider: fetched.provider ?? fetched.record.source.provider, changes };
    }
    if (fetched.unreachable && stored) {
      logger.warn("live sources unreachable, using saved copy", { cnr });
      const record: CaseRecord = { ...stored.record, source: { ...stored.record.source, kind: "cache" } };
      return { record, outdated: true, provider: "cache", changes: [] };
    }
    return null;
  },

  /**
   * The saved copy when there is one, without asking a court source: for the
   * model's case facts, which may be asked for twice in a turn. Only a case
   * never seen before is looked up (a sample case, say).
   */
  async peek(cnr: string): Promise<CaseRecord | null> {
    const stored = await cases.get(cnr);
    // A demo case's dates follow today: its saved copy goes stale overnight, so it is made again (free).
    if (stored?.record.source.kind === "sample") {
      const today = sampleCases().find((c) => c.cnr === cnr);
      if (today) {
        await save(today, false).catch(() => undefined);
        return today;
      }
    }
    if (stored) return stored.record;
    return (await this.get(cnr))?.record ?? null;
  },

  /**
   * The record with its latest order's words, for "explain the order". Court
   * records from eCourts list orders without their text; eCourtsIndia has the
   * text. Asked only when someone wants the order explained, and kept with the
   * saved record so it is fetched once. Anything else returns the record as is.
   */
  async withLatestOrderText(record: CaseRecord): Promise<CaseRecord> {
    const latest = record.orders.at(-1);
    if (!latest || latest.text || record.source.kind === "sample" || record.source.kind === "mine" || !courtData.orderTextConfigured()) return record;
    try {
      const text = await courtData.latestOrderText(record.cnr, latest);
      if (!text) return record;
      const orders = record.orders.map((o, i) => (i === record.orders.length - 1 ? { ...o, text } : o));
      const next = { ...record, orders };
      if (record.source.kind === "live") await cases.upsert(next, { track: false }).catch(() => undefined);
      return next;
    } catch (err) {
      logger.warn("order text not fetched", { err });
      return record;
    }
  },

  /** Every case the resolver can match spoken names against. */
  async known(): Promise<CaseRecord[]> {
    const byCnr = new Map<string, CaseRecord>();
    for (const c of sampleCases()) byCnr.set(c.cnr, c);
    for (const s of await cases.list({ limit: 1000 })) {
      if (s.record.source.kind !== "sample") byCnr.set(s.record.cnr, s.record);
    }
    return [...byCnr.values()];
  },

  async track(cnr: string): Promise<void> {
    await cases.setTracked(cnr, true);
  },
};
