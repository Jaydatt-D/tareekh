// Keeps the database small. Two settings decide how long things stay:
//   CLEANUP_AFTER_MINUTES (default 15): leftovers. One-off voice clips, photo
//     readings, finished messages, used link codes, Telegram claims.
//   CONVERSATION_KEEP_HOURS (default 24): what was said (turns) and chat
//     memory (sessions) after that long without a word.
// Never touched: reminder sign-ups, messages still to send, cases and their
// history, people, links between a browser and a chat, the case file.
//
// A sent reminder is kept (with its text blanked) until its hearing date has
// passed: its dedupe key is what stops a repeat lookup sending it again.
// A message stuck in 'sending' (its worker was killed mid-send) goes back to
// the queue after STUCK_SENDING_MINUTES.
// Runs from the tick (/api/cron/tick) and, on a long-running server, every
// five minutes (instrumentation-node).

import { config } from "@/platform/config";
import { store } from "@/platform/db";
import { log } from "@/platform/logger";
import { audioStore } from "@/platform/repositories/audio";
import { leases } from "@/platform/repositories/leases";
import { outbox } from "@/platform/repositories/outbox";

const USAGE_KEEP_DAYS = 90;
/** Far longer than one send can take (the dispatcher stops claiming after 40 s). */
const STUCK_SENDING_MINUTES = 10;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Today's date in India, YYYY-MM-DD. */
function todayIst(now: Date): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export async function cleanup(now: Date = new Date()): Promise<Record<string, number>> {
  const db = await store();
  const nowIso = now.toISOString();
  const leftovers = new Date(now.getTime() - config.cleanup.afterMinutes * 60_000).toISOString();
  const conversations = new Date(now.getTime() - config.cleanup.conversationHours * 60 * 60_000).toISOString();
  const usageCutoff = new Date(now.getTime() - USAGE_KEEP_DAYS * 24 * 60 * 60_000).toISOString().slice(0, 10);
  const remindersOf = "(dedupe_key LIKE 'reminder:%' OR dedupe_key LIKE 'dayof:%')";

  const removed: Record<string, number> = {};
  removed.audio = await audioStore.purge(now);
  removed.photo_readings = await db.run("DELETE FROM photo_readings WHERE created_at < ?", leftovers);

  // Finished messages. Reminders that went out stay until their hearing date.
  let outboxDeleted = await db.run("DELETE FROM outbox WHERE status IN ('failed', 'cancelled') AND created_at < ?", leftovers);
  outboxDeleted += await db.run(
    `DELETE FROM outbox WHERE status IN ('sent', 'simulated') AND NOT ${remindersOf} AND COALESCE(sent_at, created_at) < ?`,
    leftovers,
  );
  // The hearing date is the last part of a reminder's key: reminder:<cnr>:<contact>:<YYYY-MM-DD>.
  const done = await db.all<{ id: unknown; dedupe_key: string }>(`SELECT id, dedupe_key FROM outbox WHERE status IN ('sent', 'simulated') AND ${remindersOf}`);
  const today = todayIst(now);
  for (const row of done) {
    const date = row.dedupe_key.split(":").pop() ?? "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date < today) outboxDeleted += await db.run("DELETE FROM outbox WHERE id = ?", Number(row.id));
  }
  removed.outbox_deleted = outboxDeleted;
  removed.outbox_blanked = await db.run(
    "UPDATE outbox SET text = '' WHERE status IN ('sent', 'simulated') AND text <> '' AND COALESCE(sent_at, created_at) < ?",
    leftovers,
  );
  removed.outbox_requeued = await outbox.requeueStuck(new Date(now.getTime() - STUCK_SENDING_MINUTES * 60_000).toISOString());

  removed.link_codes = await db.run("DELETE FROM link_codes WHERE expires_at < ?", nowIso);
  removed.leases = await leases.sweep("tg-", now);
  removed.turns = await db.run("DELETE FROM turns WHERE created_at < ?", conversations);
  removed.sessions = await db.run("DELETE FROM sessions WHERE updated_at < ?", conversations);
  removed.usage_daily = await db.run("DELETE FROM usage_daily WHERE day < ?", usageCutoff);

  const total = Object.values(removed).reduce((a, b) => a + b, 0);
  if (total) log.info("cleanup", { component: "cleanup", ...removed });
  return removed;
}
