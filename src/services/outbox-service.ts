// Reminders and updates. Subscribing queues a reminder for the morning two
// days before the next hearing; the dispatcher sends due messages through
// WhatsApp, Telegram or a phone call, or marks them "simulated" when no messaging keys
// are set, so the whole flow is visible in the console during a demo.

import { messaging, speech } from "@/adapters";
import { config } from "@/platform/config";
import { log, maskContact } from "@/platform/logger";
import { chatIdOf } from "@/adapters/messaging/telegram";
import { cases } from "@/platform/repositories/cases";
import { caseService } from "@/services/case-service";
import { people } from "@/platform/repositories/people";
import { outbox, subscriptions, type DeliveryChannel, type OutboxItem, type Relation } from "@/platform/repositories/outbox";
import type { CaseRecord, Lang } from "@/core/domain/types";
import { withDiary } from "@/core/diary/overlay";
import { caseDiary } from "@/platform/repositories/case-diary";
import { composeDayOf, composeReminder, composeUpdate } from "@/core/grounding/templates";
import { isValidCnr } from "@/core/cnr/cnr";
import { ownsContactOf } from "@/services/accounts";
import { addDays, todayIst } from "@/core/speech/format";
import { isRecipientError } from "@/platform/registry";

const logger = log.child("outbox");

/** When to send the reminder for a hearing: REMINDER_HOUR_IST on D-N, or now if that has passed. */
export function reminderTime(hearingDate: string, now: Date = new Date(), daysBefore = config.schedule.reminderDaysBefore, hourIst = config.schedule.reminderHourIst): string | null {
  const hearingStart = Date.parse(`${hearingDate}T00:00:00+05:30`);
  if (hearingStart <= now.getTime()) return null;
  const day = addDays(hearingDate, -daysBefore);
  const at = Date.parse(`${day}T${String(hourIst).padStart(2, "0")}:00:00+05:30`);
  return new Date(Math.max(at, now.getTime())).toISOString();
}

async function queueReminder(record: CaseRecord, contact: string, channel: DeliveryChannel, lang: Lang, relation: Relation = "self") {
  if (!record.nextHearing || record.status.disposed) return undefined;
  const when = reminderTime(record.nextHearing.date);
  if (!when) return undefined;
  return await outbox.enqueue({
    kind: "reminder",
    cnr: record.cnr,
    contact,
    channel,
    lang,
    text: composeReminder(record, lang, relation),
    scheduledFor: when,
    dedupeKey: `reminder:${record.cnr}:${contact}:${record.nextHearing.date}`,
  });
}

/** The morning-of message: where, roughly when, what to bring. Not sent if the morning has passed. */
export function dayOfTime(hearingDate: string, now: Date = new Date(), hourIst = config.schedule.dayOfHourIst): string | null {
  const at = Date.parse(`${hearingDate}T${String(hourIst).padStart(2, "0")}:00:00+05:30`);
  return at > now.getTime() ? new Date(at).toISOString() : null;
}

async function queueDayOf(record: CaseRecord, contact: string, channel: DeliveryChannel, lang: Lang, relation: Relation = "self") {
  if (!config.schedule.dayOf || !record.nextHearing || record.status.disposed) return undefined;
  const when = dayOfTime(record.nextHearing.date);
  const text = composeDayOf(record, lang, relation);
  if (!when || !text) return undefined;
  return await outbox.enqueue({
    kind: "reminder",
    cnr: record.cnr,
    contact,
    channel,
    lang,
    text,
    scheduledFor: when,
    dedupeKey: `dayof:${record.cnr}:${contact}:${record.nextHearing.date}`,
  });
}

async function speaksOnTelegram(contact: string): Promise<boolean> {
  const rule = config.voiceReplies.telegram;
  if (rule !== "when_spoken") return rule === "always";
  return people.prefersVoice(`tg-${chatIdOf(contact)}`);
}

/** The cron tick has 60 s in all; cleanup and Case Watch need some of it. */
const DISPATCH_BUDGET_MS = 40_000;
const DISPATCH_BATCH = 5;

/** The hearing date a reminder or morning-of message was written for: the last part of its dedupe key. */
function plannedDate(item: OutboxItem): string | undefined {
  if (item.kind !== "reminder") return undefined;
  return item.dedupeKey?.match(/^(?:reminder|dayof):.*:(\d{4}-\d{2}-\d{2})$/)?.[1];
}

/**
 * Why a reminder must not go out after all, or null to send it.
 *
 * Late: the worker was down or the row was stuck, and the hearing day has
 * passed. (A morning-of message is only ever due on its own day, so this
 * covers it too; "Send now" in the console may still send one early.)
 *
 * Out of date: Case Watch checks every few hours and the court may have
 * moved the date since. So the court record is read once more, and compared
 * with the date this message was written for. Not with the lookup's list of
 * changes: any other lookup (the case page, a chat) may already have saved
 * the new date, and then this one finds nothing new. If the date moved or
 * the case was decided, the right reminders are planned, the person is told
 * the news, and this one is cancelled. A second subscriber's reminder,
 * claimed in the same batch, is caught the same way.
 */
async function staleReason(item: OutboxItem): Promise<string | null> {
  const date = plannedDate(item);
  if (!date) return null;
  if (date < todayIst()) return "too late: the hearing date has passed";
  // Only a real CNR can be checked with the court; a case kept from a paper has none.
  if (!isValidCnr(item.cnr)) return null;
  const res = await caseService.get(item.cnr, { fresh: true }).catch(() => null);
  // No answer: send what we have. Sample cases' dates move with today, so they would always look changed.
  if (!res || res.record.source.kind === "sample") return null;
  // Someone's own reminder follows the date they told us, unless the court has news since.
  const sub = await subscriptions.find(item.cnr, item.contact).catch(() => undefined);
  const known = sub?.ownerId ? withDiary(res.record, await caseDiary.list(sub.ownerId, item.cnr).catch(() => [])) : null;
  const record = known?.record ?? res.record;
  if (!record.status.disposed && record.nextHearing?.date === date) return null;
  if (known?.youNewer) {
    await outboxService.replanFor(record, sub!);
    return "the date they told us changed; re-planned";
  }
  await outboxService.onCaseChanged(res.record, { notify: true });
  return "the court changed the date; re-planned";
}

/** One message's whole delivery; whatever it throws, the next one still goes. */
async function deliverSafely(item: OutboxItem): Promise<void> {
  try {
    await outboxService.deliver(item);
  } catch (err) {
    // Left in 'sending'; cleanup puts it back in the queue after a while.
    logger.error("message delivery crashed", { id: item.id, err });
  }
}

export const outboxService = {
  /** Subscribe a phone number to a case and queue its next reminder. */
  /** track: false for a case the court records don't have (one kept from a paper). */
  /** record: the case as this person knows it (their updates applied); ownerId: whose reminder it is. */
  /**
   * Sign a contact up for a case. `base` is the court record (or the case the
   * owner added). The reminder follows someone's own updates only when the
   * contact is provably theirs; otherwise it follows whoever proved it before,
   * or the court record: a number typed on the web can't be sent another
   * person's dates, nor take over reminders that follow someone else's.
   */
  async subscribe(base: CaseRecord, contact: string, channel: DeliveryChannel, lang: Lang, relation: Relation = "self", opts: { track?: boolean; ownerId?: string } = {}) {
    const ownerId = (await ownsContactOf(opts.ownerId, contact)) ? opts.ownerId : undefined;
    const sub = await subscriptions.upsert({ cnr: base.cnr, contact, channel, lang, relation, ownerId });
    const entries = sub.ownerId ? await caseDiary.list(sub.ownerId, base.cnr).catch(() => []) : [];
    const record = entries.length ? withDiary(base, entries).record : base;
    // This contact's reminders follow this record's date from now on.
    await outbox.cancelPendingFor(record.cnr, contact, "reminder", record.status.disposed ? undefined : record.nextHearing?.date);
    if (opts.track !== false) await cases.setTracked(record.cnr, true);
    const reminder = await queueReminder(record, contact, channel, lang, relation);
    await queueDayOf(record, contact, channel, lang, relation);
    logger.info("subscribed", { cnr: record.cnr, contact: maskContact(contact), channel, relation, reminderAt: reminder?.scheduledFor });
    // Only the proven owner sees dates from their own updates; anyone else is answered from the court record.
    return { subscription: sub, reminder, record: ownerId && sub.ownerId === ownerId ? record : base };
  },

  /** One subscriber's reminders, re-planned for the case as they know it (their date, or none if decided). */
  async replanFor(record: CaseRecord, s: { contact: string; channel: DeliveryChannel; lang: Lang; relation: Relation }): Promise<void> {
    const open = !record.status.disposed && record.nextHearing;
    await outbox.cancelPendingFor(record.cnr, s.contact, "reminder", open ? record.nextHearing!.date : undefined);
    if (!open) return;
    await queueReminder(record, s.contact, s.channel, s.lang, s.relation);
    await queueDayOf(record, s.contact, s.channel, s.lang, s.relation);
  },

  /** The court record changed: re-plan reminders and tell every subscriber. */
  async onCaseChanged(record: CaseRecord, opts: { notify: boolean }): Promise<number> {
    const subs = await subscriptions.forCase(record.cnr);
    if (!subs.length) return 0;
    for (const s of subs) {
      // Someone whose own newer update still stands keeps their date, and is not told of a court change it overrides.
      const known = s.ownerId ? withDiary(record, await caseDiary.list(s.ownerId, record.cnr).catch(() => [])) : null;
      if (known?.youNewer) {
        await outboxService.replanFor(known.record, s);
        continue;
      }
      // Reminders already written for the current date stay: their dedupe keys
      // would stop them being queued again below.
      await outbox.cancelPendingFor(record.cnr, s.contact, "reminder", record.status.disposed ? undefined : record.nextHearing?.date);
      await queueReminder(record, s.contact, s.channel, s.lang, s.relation);
      await queueDayOf(record, s.contact, s.channel, s.lang, s.relation);
      if (opts.notify) {
        await outbox.enqueue({
          kind: "update",
          cnr: record.cnr,
          contact: s.contact,
          channel: s.channel,
          lang: s.lang,
          text: composeUpdate(record, s.lang),
          scheduledFor: new Date().toISOString(),
          dedupeKey: `update:${record.cnr}:${s.contact}:${record.nextHearing?.date ?? "none"}:${record.status.disposed ? "d" : "p"}`,
        });
      }
    }
    return subs.length;
  },

  async deliver(item: OutboxItem): Promise<OutboxItem | undefined> {
    // Everything, the court check included, is inside the try: whatever
    // throws, the row leaves 'sending' (to be retried, or as failed).
    try {
      const stale = await staleReason(item);
      if (stale) {
        await outbox.finish(item.id, { status: "cancelled", error: stale });
        logger.info("reminder not sent", { id: item.id, cnr: item.cnr, why: stale });
        return await outbox.get(item.id);
      }
      // Telegram: a voice note only for someone whose last message was one
      // (or TELEGRAM_VOICE_REPLIES=always). Calls and WhatsApp keep their voice.
      const speak = item.channel !== "telegram" || (await speaksOnTelegram(item.contact));
      const audio = speak ? await speech.synthesize(item.text, item.lang).catch(() => null) : null;
      const audioUrl = audio ? `${config.publicBaseUrl}${audio.url}` : undefined;
      const res =
        item.channel === "call"
          ? await messaging.call(item.contact, { audioUrl, text: item.text, lang: item.lang })
          : item.channel === "telegram"
            ? await messaging.sendTelegram(item.contact, item.text, audio?.url)
            : await messaging.sendWhatsApp(item.contact, item.text, audioUrl);
      const status = res.provider === "simulated" ? "simulated" : "sent";
      await outbox.finish(item.id, { status, provider: res.provider });
      logger.info(`message ${status}`, { id: item.id, kind: item.kind, channel: item.channel, contact: maskContact(item.contact), provider: res.provider });
    } catch (err) {
      // Blocked the bot, number not on WhatsApp: another try won't reach them.
      const retry = item.attempts < 3 && !isRecipientError(err);
      await outbox.finish(item.id, {
        status: retry ? "pending" : "failed",
        error: err instanceof Error ? err.message : String(err),
        retryAt: retry ? new Date(Date.now() + item.attempts * 5 * 60_000).toISOString() : undefined,
      });
      logger.error("message delivery failed", { id: item.id, attempts: item.attempts, willRetry: retry, err });
    }
    return await outbox.get(item.id);
  },

  /**
   * Send everything that is due. Called by the background loop and the cron
   * tick. A few rows are claimed at a time, and no more once `budgetMs` has
   * passed, so a host that stops the request (Vercel: 60 s) never kills it
   * holding a long list of claimed rows.
   */
  async dispatchDue(opts: { budgetMs?: number; batch?: number } = {}): Promise<number> {
    const deadline = Date.now() + (opts.budgetMs ?? DISPATCH_BUDGET_MS);
    const batch = opts.batch ?? DISPATCH_BATCH;
    let handled = 0;
    while (Date.now() < deadline) {
      const due = await outbox.claimDue(batch);
      for (const [i, item] of due.entries()) {
        if (Date.now() >= deadline) {
          // Out of time: give back the rest untried, for the next run.
          for (const rest of due.slice(i)) await outbox.release(rest.id);
          return handled;
        }
        await deliverSafely(item);
        handled += 1;
      }
      if (due.length < batch) break;
    }
    return handled;
  },

  /**
   * Send what is already due for one contact. A reminder set close to the
   * hearing is due at once; on Vercel no background loop runs, so it is sent
   * right after the reply instead of waiting for the console.
   */
  async sendDueFor(contact: string): Promise<number> {
    const due = await outbox.claimDueFor(contact);
    for (const item of due) await deliverSafely(item);
    return due.length;
  },

  /** "Send now" from the console. */
  async sendNow(id: number): Promise<OutboxItem | undefined> {
    const item = await outbox.claim(id);
    if (!item) return await outbox.get(id);
    return outboxService.deliver(item);
  },
};
