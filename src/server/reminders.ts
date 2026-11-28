// Hearing reminders: saved when a case is answered for someone whose phone
// number we know, sent REMINDER_DAYS_BEFORE days before the hearing at
// REMINDER_HOUR_IST, as a WhatsApp voice note (default) or a phone call.
// A loop started from instrumentation.ts checks for due reminders every minute.

import crypto from "node:crypto";
import { config } from "@/lib/config";
import { db, type Reminder } from "@/server/data/db";
import { formatDate, phrases, LANGS, type Lang } from "@/lib/i18n/languages";
import { absoluteAudioUrl, synthesize } from "@/server/speech/tts";
import { placeCall, sendWhatsApp, VoiceResponse, KeyNotSetError } from "@/server/channels/twilio";

/** The moment to send: N days before the hearing, at H:00 IST. */
export function reminderTime(hearingDate: string, now = new Date()): Date | null {
  const hearing = new Date(`${hearingDate}T00:00:00+05:30`);
  if (hearing.getTime() <= now.getTime()) return null;
  const hh = String(config.reminders.hourIst).padStart(2, "0");
  const send = new Date(`${hearingDate}T${hh}:00:00+05:30`);
  send.setUTCDate(send.getUTCDate() - config.reminders.daysBefore);
  // Hearing is sooner than N days away: remind right now.
  return send.getTime() < now.getTime() ? now : send;
}

export function scheduleReminder(input: {
  cnr: string;
  phone: string;
  lang: Lang;
  court: string;
  hearingDate: string;
  channel?: "whatsapp" | "call";
}): Reminder | null {
  const sendAt = reminderTime(input.hearingDate);
  if (!sendAt) return null;
  return db.upsertReminder({
    id: crypto.randomUUID(),
    cnr: input.cnr,
    phone: input.phone,
    channel: input.channel ?? config.reminders.channel,
    lang: input.lang,
    court: input.court,
    hearingDate: input.hearingDate,
    sendAt: sendAt.toISOString(),
    status: "scheduled",
    createdAt: new Date().toISOString(),
  });
}

export async function sendReminder(r: Reminder): Promise<Reminder> {
  const text = phrases(r.lang).reminderMsg(r.court, formatDate(r.hearingDate, r.lang));
  try {
    const audio = await synthesize(text, r.lang);
    if (r.channel === "call") {
      const vr = new VoiceResponse();
      if (audio) vr.play(absoluteAudioUrl(audio.url));
      else vr.say({ language: LANGS[r.lang].bcp47 as never }, text);
      await placeCall(r.phone, vr.toString());
    } else {
      await sendWhatsApp(r.phone, text, audio ? absoluteAudioUrl(audio.url) : undefined);
    }
    db.updateReminder(r.id, { status: "sent", sentAt: new Date().toISOString(), error: undefined });
  } catch (err) {
    const message = err instanceof KeyNotSetError ? err.message : `Send failed: ${(err as Error).message}`;
    console.warn("[reminders]", r.id, message);
    db.updateReminder(r.id, { status: "failed", error: message });
  }
  return db.getReminder(r.id)!;
}

export async function runDueReminders(now = new Date()): Promise<number> {
  const due = db.listReminders().filter((r) => r.status === "scheduled" && new Date(r.sendAt).getTime() <= now.getTime());
  for (const r of due) await sendReminder(r);
  return due.length;
}

const LOOP_KEY = Symbol.for("tareekh.reminderLoop");

export function startReminderLoop() {
  const g = globalThis as unknown as Record<symbol, NodeJS.Timeout | undefined>;
  if (g[LOOP_KEY]) return;
  const tick = () => {
    runDueReminders().catch((err) => console.error("[reminders] loop error:", err));
  };
  g[LOOP_KEY] = setInterval(tick, 60_000);
  setTimeout(tick, 5_000);
  console.log("[reminders] loop started");
}
