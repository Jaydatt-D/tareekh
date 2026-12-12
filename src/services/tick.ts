// One beat of the background work, for hosts where nothing runs between
// requests (Vercel): send due reminders and updates, clean up, and (only with
// CASE_WATCH_AUTO=true) refresh tracked cases at most once per
// WATCH_INTERVAL_MINUTES. By default Case Watch runs only from the console. Supabase pg_cron
// calls it every minute through /api/cron/tick; Vercel Cron once a day as a
// safety net. A long-running server (npm start, Docker) has its own loops.

import crypto from "node:crypto";
import { config } from "@/platform/config";
import { log } from "@/platform/logger";
import { leases } from "@/platform/repositories/leases";
import { outboxService } from "@/services/outbox-service";
import { cleanup } from "@/services/cleanup";
import { runCaseWatch } from "@/services/watch-service";

export type TickReport = { sent: number; cleaned: Record<string, number>; watched: boolean; errors: string[] };

/** /api/cron/tick may run 60 s; the steps share 50 of them, leaving room to answer. */
const TICK_BUDGET_MS = 50_000;
/** Too little time left for Case Watch to be worth starting: the next tick runs it. */
const WATCH_MIN_MS = 5_000;

export async function tick(now: Date = new Date()): Promise<TickReport> {
  const started = Date.now();
  const report: TickReport = { sent: 0, cleaned: {}, watched: false, errors: [] };
  const step = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (err) {
      report.errors.push(name);
      log.error("tick step failed", { component: "tick", step: name, err });
    }
  };
  await step("outbox", async () => {
    report.sent = await outboxService.dispatchDue();
  });
  await step("cleanup", async () => {
    report.cleaned = await cleanup(now);
  });
  await step("watch", async () => {
    if (!config.schedule.watchAuto) return;
    const left = started + TICK_BUDGET_MS - Date.now();
    if (left < WATCH_MIN_MS) return;
    // A fresh holder each time: the lease is only granted once it has expired,
    // so Case Watch runs at most once per interval however often the tick comes.
    const watchMs = config.schedule.watchIntervalMinutes * 60_000;
    if (!(await leases.acquire("case-watch-tick", `tick-${crypto.randomUUID()}`, watchMs, now))) return;
    // Cases it has no time for come first next run (see cases.toWatch).
    await runCaseWatch({ budgetMs: left });
    report.watched = true;
  });
  return report;
}
