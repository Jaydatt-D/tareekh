// Subscriptions (who wants reminders for which case) and the outbox (every
// reminder or update we intend to send). Messages are written to the outbox
// first and dispatched later, so a restart never loses or double-sends one:
// a row is claimed with a single UPDATE before any network call.

import { getDb, nowIso, tx } from "@/platform/db";
import type { Channel, Lang } from "@/core/domain/types";

export type DeliveryChannel = "whatsapp" | "call";
/** Whose reminder it is: the person's own, or a family member's (a son for his father's case). */
export type Relation = "self" | "family";

export type Subscription = {
  id: number;
  cnr: string;
  contact: string;
  channel: DeliveryChannel;
  lang: Lang;
  relation: Relation;
  consentAt: string;
  active: boolean;
  createdAt: string;
};

export type OutboxStatus = "pending" | "sending" | "sent" | "simulated" | "failed" | "cancelled";
export type OutboxKind = "reminder" | "update" | "welcome";

export type OutboxItem = {
  id: number;
  kind: OutboxKind;
  cnr: string;
  contact: string;
  channel: DeliveryChannel;
  lang: Lang;
  text: string;
  status: OutboxStatus;
  scheduledFor: string;
  sentAt?: string;
  attempts: number;
  provider?: string;
  error?: string;
  createdAt: string;
};

type OutboxRow = {
  id: number;
  kind: OutboxKind;
  cnr: string;
  contact: string;
  channel: DeliveryChannel;
  lang: Lang;
  text: string;
  status: OutboxStatus;
  scheduled_for: string;
  sent_at: string | null;
  attempts: number;
  provider: string | null;
  error: string | null;
  created_at: string;
};

function toItem(r: OutboxRow): OutboxItem {
  return {
    id: r.id,
    kind: r.kind,
    cnr: r.cnr,
    contact: r.contact,
    channel: r.channel,
    lang: r.lang,
    text: r.text,
    status: r.status,
    scheduledFor: r.scheduled_for,
    sentAt: r.sent_at ?? undefined,
    attempts: r.attempts,
    provider: r.provider ?? undefined,
    error: r.error ?? undefined,
    createdAt: r.created_at,
  };
}

export function deliveryChannelFor(channel: Channel): DeliveryChannel {
  return channel === "voice" ? "call" : "whatsapp";
}

export const subscriptions = {
  upsert(input: { cnr: string; contact: string; channel: DeliveryChannel; lang: Lang; relation?: Relation }): Subscription {
    const now = nowIso();
    getDb()
      .prepare(
        `INSERT INTO subscriptions (cnr, contact, channel, lang, relation, consent_at, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(cnr, contact) DO UPDATE SET channel = excluded.channel, lang = excluded.lang, relation = excluded.relation, active = 1`,
      )
      .run(input.cnr, input.contact, input.channel, input.lang, input.relation ?? "self", now, now);
    return this.find(input.cnr, input.contact)!;
  },

  find(cnr: string, contact: string): Subscription | undefined {
    const r = getDb().prepare("SELECT * FROM subscriptions WHERE cnr = ? AND contact = ?").get(cnr, contact) as
      | Record<string, unknown>
      | undefined;
    return r ? mapSub(r) : undefined;
  },

  forCase(cnr: string): Subscription[] {
    return (getDb().prepare("SELECT * FROM subscriptions WHERE cnr = ? AND active = 1").all(cnr) as Record<string, unknown>[]).map(mapSub);
  },

  all(): Subscription[] {
    return (getDb().prepare("SELECT * FROM subscriptions ORDER BY id DESC LIMIT 500").all() as Record<string, unknown>[]).map(mapSub);
  },

  /** "Delete my data": stop everything for a contact. */
  removeContact(contact: string): number {
    const db = getDb();
    db.prepare("UPDATE outbox SET status = 'cancelled' WHERE contact = ? AND status = 'pending'").run(contact);
    return Number(db.prepare("DELETE FROM subscriptions WHERE contact = ?").run(contact).changes);
  },
};

function mapSub(r: Record<string, unknown>): Subscription {
  return {
    id: Number(r.id),
    cnr: String(r.cnr),
    contact: String(r.contact),
    channel: r.channel as DeliveryChannel,
    lang: r.lang as Lang,
    relation: r.relation === "family" ? "family" : "self",
    consentAt: String(r.consent_at),
    active: Boolean(r.active),
    createdAt: String(r.created_at),
  };
}

export const outbox = {
  /** Queue a message. A dedupe key (e.g. "reminder:CNR:contact:date") makes re-queueing a no-op. */
  enqueue(input: {
    kind: OutboxKind;
    cnr: string;
    contact: string;
    channel: DeliveryChannel;
    lang: Lang;
    text: string;
    scheduledFor: string;
    dedupeKey?: string;
  }): OutboxItem | undefined {
    const db = getDb();
    const res = db
      .prepare(
        `INSERT INTO outbox (kind, cnr, contact, channel, lang, text, dedupe_key, status, scheduled_for, attempts, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?) ON CONFLICT(dedupe_key) DO NOTHING`,
      )
      .run(input.kind, input.cnr, input.contact, input.channel, input.lang, input.text, input.dedupeKey ?? null, input.scheduledFor, nowIso());
    if (Number(res.changes) === 0 && input.dedupeKey) {
      const existing = db.prepare("SELECT * FROM outbox WHERE dedupe_key = ?").get(input.dedupeKey) as OutboxRow | undefined;
      return existing ? toItem(existing) : undefined;
    }
    return this.get(Number(res.lastInsertRowid));
  },

  get(id: number): OutboxItem | undefined {
    const r = getDb().prepare("SELECT * FROM outbox WHERE id = ?").get(id) as OutboxRow | undefined;
    return r ? toItem(r) : undefined;
  },

  /** Claim due rows atomically (pending → sending) and return them. */
  claimDue(limit = 20, now = nowIso()): OutboxItem[] {
    return tx((db) => {
      const due = db
        .prepare("SELECT * FROM outbox WHERE status = 'pending' AND scheduled_for <= ? ORDER BY scheduled_for LIMIT ?")
        .all(now, limit) as OutboxRow[];
      const claim = db.prepare("UPDATE outbox SET status = 'sending', attempts = attempts + 1 WHERE id = ? AND status = 'pending'");
      return due.filter((r) => Number(claim.run(r.id).changes) === 1).map((r) => toItem({ ...r, status: "sending", attempts: r.attempts + 1 }));
    });
  },

  /** Claim one row regardless of schedule ("Send now" in the console). */
  claim(id: number): OutboxItem | undefined {
    const db = getDb();
    const res = db
      .prepare("UPDATE outbox SET status = 'sending', attempts = attempts + 1 WHERE id = ? AND status IN ('pending', 'failed', 'simulated')")
      .run(id);
    return Number(res.changes) === 1 ? this.get(id) : undefined;
  },

  finish(id: number, result: { status: "sent" | "simulated" | "failed" | "pending"; provider?: string; error?: string; retryAt?: string }): void {
    getDb()
      .prepare(
        `UPDATE outbox SET status = ?, provider = COALESCE(?, provider), error = ?, sent_at = CASE WHEN ? IN ('sent','simulated') THEN ? ELSE sent_at END,
         scheduled_for = COALESCE(?, scheduled_for) WHERE id = ?`,
      )
      .run(result.status, result.provider ?? null, result.error ?? null, result.status, nowIso(), result.retryAt ?? null, id);
  },

  cancelPending(cnr: string, kind: OutboxKind): number {
    return Number(getDb().prepare("UPDATE outbox SET status = 'cancelled' WHERE cnr = ? AND kind = ? AND status = 'pending'").run(cnr, kind).changes);
  },

  list(opts: { status?: OutboxStatus; cnr?: string; limit?: number } = {}): OutboxItem[] {
    const where: string[] = [];
    const params: (string | number)[] = [];
    if (opts.status) {
      where.push("status = ?");
      params.push(opts.status);
    }
    if (opts.cnr) {
      where.push("cnr = ?");
      params.push(opts.cnr);
    }
    params.push(opts.limit ?? 200);
    const rows = getDb()
      .prepare(`SELECT * FROM outbox ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY scheduled_for DESC LIMIT ?`)
      .all(...params) as OutboxRow[];
    return rows.map(toItem);
  },

  stats(): Record<OutboxStatus, number> {
    const rows = getDb().prepare("SELECT status, COUNT(*) AS n FROM outbox GROUP BY status").all() as { status: OutboxStatus; n: number }[];
    const out: Record<OutboxStatus, number> = { pending: 0, sending: 0, sent: 0, simulated: 0, failed: 0, cancelled: 0 };
    for (const r of rows) out[r.status] = r.n;
    return out;
  },
};
