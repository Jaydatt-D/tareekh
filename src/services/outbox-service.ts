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
import { composeDayOf, composeReminder, composeUpdate } from "@/core/grounding/templates";
import { addDays } from "@/core/speech/format";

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

export const outboxService = {
  /** Subscribe a phone number to a case and queue its next reminder. */
  /** track: false for a case the court records don't have (one kept from a paper). */
  async subscribe(record: CaseRecord, contact: string, channel: DeliveryChannel, lang: Lang, relation: Relation = "self", opts: { track?: boolean } = {}) {
    const sub = await subscriptions.upsert({ cnr: record.cnr, contact, channel, lang, relation });
    if (opts.track !== false) await cases.setTracked(record.cnr, true);
    const reminder = await queueReminder(record, contact, channel, lang, relation);
    await queueDayOf(record, contact, channel, lang, relation);
    logger.info("subscribed", { cnr: record.cnr, contact: maskContact(contact), channel, relation, reminderAt: reminder?.scheduledFor });
    return { subscription: sub, reminder };
  },

  /** The case changed: re-plan reminders and tell every subscriber. */
  async onCaseChanged(record: CaseRecord, opts: { notify: boolean }): Promise<number> {
    const subs = await subscriptions.forCase(record.cnr);
    if (!subs.length) return 0;
    await outbox.cancelPending(record.cnr, "reminder");
    for (const s of subs) {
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
    // Case Watch checks every few hours; the court may have moved the date
    // since. Check once more just before a reminder goes out: if the date
    // changed or the case was decided, this one is cancelled, the right ones
    // are planned, and the person is told the news instead.
    if (item.kind === "reminder") {
      const res = await caseService.get(item.cnr, { fresh: true }).catch(() => null);
      if (res?.changes.some((c) => c.type === "next_date_changed" || c.type === "disposed")) {
        await outboxService.onCaseChanged(res.record, { notify: true });
        await outbox.finish(item.id, { status: "cancelled", error: "the court changed the date; re-planned" });
        logger.info("stale reminder replaced", { id: item.id, cnr: item.cnr });
        return await outbox.get(item.id);
      }
    }
    try {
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
      const retry = item.attempts < 3;
      await outbox.finish(item.id, {
        status: retry ? "pending" : "failed",
        error: err instanceof Error ? err.message : String(err),
        retryAt: retry ? new Date(Date.now() + item.attempts * 5 * 60_000).toISOString() : undefined,
      });
      logger.error("message delivery failed", { id: item.id, attempts: item.attempts, willRetry: retry, err });
    }
    return await outbox.get(item.id);
  },

  /** Send everything that is due. Called by the background loop. */
  async dispatchDue(): Promise<number> {
    const due = await outbox.claimDue();
    for (const item of due) await outboxService.deliver(item);
    return due.length;
  },

  /**
   * Send what is already due for one contact. A reminder set close to the
   * hearing is due at once; on Vercel no background loop runs, so it is sent
   * right after the reply instead of waiting for the console.
   */
  async sendDueFor(contact: string): Promise<number> {
    const due = await outbox.claimDueFor(contact);
    for (const item of due) await outboxService.deliver(item);
    return due.length;
  },

  /** "Send now" from the console. */
  async sendNow(id: number): Promise<OutboxItem | undefined> {
    const item = await outbox.claim(id);
    if (!item) return await outbox.get(id);
    return outboxService.deliver(item);
  },
};
