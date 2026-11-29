// Case Watch: refresh every tracked case, turn changes into events, re-plan
// reminders and tell subscribers in their language. Runs on a timer (see
// instrumentation.ts) and on demand from the console.

import { cases } from "@/platform/repositories/cases";
import { log } from "@/platform/logger";
import { caseService } from "@/services/case-service";
import { outboxService } from "@/services/outbox-service";

const logger = log.child("watch");

export type WatchReport = { checked: number; changed: number; notified: number; failed: number; ms: number };

let running = false;

export async function runCaseWatch(): Promise<WatchReport> {
  const started = Date.now();
  const report: WatchReport = { checked: 0, changed: 0, notified: 0, failed: 0, ms: 0 };
  if (running) return report;
  running = true;
  try {
    for (const stored of await cases.list({ trackedOnly: true })) {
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
  logger.info("case watch finished", { ...report });
  return report;
}
