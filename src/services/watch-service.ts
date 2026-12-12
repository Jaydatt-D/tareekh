// Case Watch: refresh every tracked case, turn changes into events, re-plan
// reminders and tell subscribers in their language. Runs on a timer (see
// instrumentation.ts) and on demand from the console.
//
// Only cases someone is still waiting on are fetched (each fetch can be a
// paid scrape): pending, from the court records, with an active reminder.
// Sample cases are left out: their dates move with today, so every run would
// find a "new date" and message the subscribers.

import { isValidCnr } from "@/core/cnr/cnr";
import { cases } from "@/platform/repositories/cases";
import { log } from "@/platform/logger";
import { caseService } from "@/services/case-service";
import { outboxService } from "@/services/outbox-service";

const logger = log.child("watch");

/** One run stops starting new fetches after this; the cron tick has 60 s in all. */
const WATCH_BUDGET_MS = 40_000;

export type WatchReport = { checked: number; changed: number; notified: number; failed: number; ms: number };

let running = false;
let last: { at: string; report: WatchReport } | undefined;

/** When Case Watch last finished in this process, and what it found (for the console). */
export const lastCaseWatch = () => last;

/** budgetMs: less time than usual (what is left of a cron tick); never more than 40 s. */
export async function runCaseWatch(opts: { budgetMs?: number } = {}): Promise<WatchReport> {
  const started = Date.now();
  const deadline = started + Math.min(opts.budgetMs ?? WATCH_BUDGET_MS, WATCH_BUDGET_MS);
  const report: WatchReport = { checked: 0, changed: 0, notified: 0, failed: 0, ms: 0 };
  if (running) return report;
  running = true;
  try {
    for (const stored of await cases.toWatch()) {
      // The rest wait for the next run, which starts with them (oldest first).
      if (Date.now() >= deadline) break;
      if (!isValidCnr(stored.record.cnr)) continue;
      report.checked += 1;
      try {
        const res = await caseService.get(stored.record.cnr, { fresh: true });
        if (!res) continue;
        const meaningful = res.changes.filter((c) => c.type === "next_date_changed" || c.type === "disposed");
        if (res.changes.length) report.changed += 1;
        if (meaningful.length) report.notified += await outboxService.onCaseChanged(res.record, { notify: true });
      } catch (err) {
        report.failed += 1;
        logger.warn("refresh failed", { cnr: stored.record.cnr, err });
      }
    }
  } finally {
    running = false;
  }
  report.ms = Date.now() - started;
  last = { at: new Date().toISOString(), report };
  logger.info("case watch finished", { ...report });
  return report;
}
