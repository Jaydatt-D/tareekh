// Node-only boot: open and migrate the database, then (unless this server
// is TAREEKH_ROLE=web) start the two background loops:
//   - outbox dispatcher: sends due reminders and updates. Safe to run on
//     several workers: due rows are claimed atomically.
//   Case Watch is not one of them: a refresh can change a case's dates, so it
//   runs only from the console's button.
//   - cleanup: every five minutes (CLEANUP_AFTER_MINUTES, CONVERSATION_KEEP_HOURS).

import { store } from "@/platform/db";
import { config } from "@/platform/config";
import { log } from "@/platform/logger";
import { outboxService } from "@/services/outbox-service";
import { cleanup } from "@/services/cleanup";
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
    await store();
  } catch (err) {
    log.error("database failed to open", { component: "boot", err });
    return;
  }

  if (config.role === "web") {
    log.info("Tareekh started (web only; background loops run on a worker)", { component: "boot", env: config.env });
    return;
  }

  const outboxMs = config.schedule.outboxIntervalSeconds * 1000;
  const tick = async () => {
    try {
      await outboxService.dispatchDue();
    } catch (err) {
      log.error("outbox loop failed", { component: "boot", err });
    }
  };
  setTimeout(tick, 5_000);
  setInterval(tick, outboxMs).unref();
  // Leftovers and old conversations, as the settings say.
  const sweep = () => cleanup().catch((err) => log.error("cleanup failed", { component: "boot", err }));
  setTimeout(sweep, 10_000);
  setInterval(sweep, 5 * 60_000).unref();

  log.info("Tareekh started", { component: "boot", role: config.role, outboxEverySec: outboxMs / 1000, caseWatch: "button only", env: config.env });
}
