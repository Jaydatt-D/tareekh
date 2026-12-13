// When a to-do on the lawyer's home is done. The same rules say "Done" on the
// page the to-do leads to, so the two never disagree.

import { todayIst } from "@/core/speech/format";

type Msg = { linkId: number; kind: string; sendOn: string; createdAt: string };

/** The IST day a timestamp falls on. */
export const istDay = (iso: string) => todayIst(new Date(iso));

/**
 * "Hearing tomorrow: send a reminder" is done once a reminder for that
 * client shows on or before the hearing and no earlier than today.
 */
export function hearingReminder<M extends Msg>(linkId: number, nextDate: string | undefined, messages: M[], today: string): M | undefined {
  if (!nextDate) return undefined;
  return messages.find((m) => m.linkId === linkId && m.kind === "reminder" && m.sendOn >= today && m.sendOn <= nextDate);
}

/**
 * "They haven't answered / opened": done for today once the lawyer has sent
 * that client something since, today. Still waiting tomorrow, it comes back.
 */
export function nudgedToday<M extends Msg>(linkId: number, since: string, messages: M[], today: string): M | undefined {
  return messages.find((m) => m.linkId === linkId && m.createdAt > since && istDay(m.createdAt) === today);
}
