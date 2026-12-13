// One beat of the background work, for hosts where nothing runs between
// requests (Vercel): send due reminders and updates, and clean up. Case Watch
// never runs by itself: a refresh can change a case's dates, so a person
// starts it from the console's button. Supabase pg_cron
// calls it every minute through /api/cron/tick; Vercel Cron once a day as a
// safety net. A long-running server (npm start, Docker) has its own loops.

import { log } from "@/platform/logger";
import { outboxService } from "@/services/outbox-service";
import { cleanup } from "@/services/cleanup";

export type TickReport = { sent: number; cleaned: Record<string, number>; watched: boolean; errors: string[] };

export async function tick(now: Date = new Date()): Promise<TickReport> {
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
  return report;
}
