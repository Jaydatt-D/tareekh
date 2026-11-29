// Node-only boot: open and migrate the database, then start the two
// background loops:
//   - outbox dispatcher: sends due reminders and updates
//   - Case Watch: refreshes tracked cases and detects changes

import { getDb } from "@/platform/db";
import { config } from "@/platform/config";
import { log } from "@/platform/logger";
import { outboxService } from "@/services/outbox-service";
import { runCaseWatch } from "@/services/watch-service";
import "@/adapters";

export async function boot(): Promise<void> {
  // node:sqlite prints an "experimental" warning on load; it is expected.
  const emit = process.emitWarning.bind(process);
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    const text = typeof warning === "string" ? warning : warning.message;
    if (/SQLite is an experimental feature/.test(text)) return;
    return (emit as (...a: unknown[]) => void)(warning, ...rest);
  }) as typeof process.emitWarning;

  const g = globalThis as unknown as { __tareekhLoops?: boolean };
  if (g.__tareekhLoops) return;
  g.__tareekhLoops = true;

  try {
    getDb();
  } catch (err) {
    log.error("database failed to open", { component: "boot", err });
    return;
  }

  const outboxMs = config.schedule.outboxIntervalSeconds * 1000;
  const watchMs = config.schedule.watchIntervalMinutes * 60_000;
  const tick = async () => {
    try {
      await outboxService.dispatchDue();
    } catch (err) {
      log.error("outbox loop failed", { component: "boot", err });
    }
  };
  setTimeout(tick, 5_000);
  setInterval(tick, outboxMs).unref();
  setInterval(() => {
    runCaseWatch().catch((err) => log.error("case watch failed", { component: "boot", err }));
  }, watchMs).unref();

  log.info("Tareekh started", { component: "boot", outboxEverySec: outboxMs / 1000, watchEveryMin: watchMs / 60_000, env: config.env });
}
