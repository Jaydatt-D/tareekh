// Subscriptions (who wants reminders for which case) and the outbox (every
// reminder or update we intend to send). Messages are written to the outbox
// first and dispatched later, so a restart never loses or double-sends one:
// due rows are claimed with one UPDATE … RETURNING before any network call,
// and on Postgres with FOR UPDATE SKIP LOCKED, so several workers can
// dispatch at once without sending a message twice.

import { nowIso, num, store, type Row } from "@/platform/db";
import type { Channel, Lang } from "@/core/domain/types";

export type DeliveryChannel = "whatsapp" | "call" | "telegram";
/** Whose reminder it is: the person's own, or a family member's (a son for his father's case). */
export type Relation = "self" | "family";

export type Subscription = {
  id: number;
  cnr: string;
  contact: string;
  channel: DeliveryChannel;
  lang: Lang;
  relation: Relation;
  /** Whose reminder it is (their conversation), so it follows the date they told us. */
  ownerId?: string;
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
  /** reminder:<cnr>:<contact>:<YYYY-MM-DD> or dayof:…: ends with the hearing date the message was written for. */
  dedupeKey?: string;
  createdAt: string;
};

function toItem(r: Row): OutboxItem {
  return {
    id: num(r.id),
    kind: r.kind as OutboxKind,
    cnr: String(r.cnr),
    contact: String(r.contact),
    channel: r.channel as DeliveryChannel,
    lang: r.lang as Lang,
    text: String(r.text),
    status: r.status as OutboxStatus,
    scheduledFor: String(r.scheduled_for),
    sentAt: (r.sent_at as string | null) ?? undefined,
    attempts: num(r.attempts),
    provider: (r.provider as string | null) ?? undefined,
    error: (r.error as string | null) ?? undefined,
    dedupeKey: (r.dedupe_key as string | null) ?? undefined,
    createdAt: String(r.created_at),
  };
}

function mapSub(r: Row): Subscription {
  return {
    id: num(r.id),
    cnr: String(r.cnr),
    contact: String(r.contact),
    channel: r.channel as DeliveryChannel,
    lang: r.lang as Lang,
    relation: r.relation === "family" ? "family" : "self",
    ...(r.owner_id ? { ownerId: String(r.owner_id) } : {}),
    consentAt: String(r.consent_at),
    active: Boolean(num(r.active)),
    createdAt: String(r.created_at),
  };
}

/** How to reach `contact`. A family member's phone number given in a Telegram chat goes to WhatsApp. */
export function deliveryChannelFor(channel: Channel, contact?: string): DeliveryChannel {
  if (contact?.startsWith("tg:")) return "telegram";
  return channel === "voice" ? "call" : "whatsapp";
}

export const subscriptions = {
  async upsert(input: { cnr: string; contact: string; channel: DeliveryChannel; lang: Lang; relation?: Relation; ownerId?: string }): Promise<Subscription> {
    const now = nowIso();
    await (await store()).run(
      `INSERT INTO subscriptions (cnr, contact, channel, lang, relation, owner_id, consent_at, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
       -- Whose updates the reminder follows: only an owner proven to own the
       -- contact is ever passed in, so a proven sign-up sets it and an
       -- unproven one (a number typed on the web) leaves it as it was.
       ON CONFLICT(cnr, contact) DO UPDATE SET channel = excluded.channel, lang = excluded.lang, relation = excluded.relation,
         owner_id = COALESCE(excluded.owner_id, subscriptions.owner_id), active = 1`,
      input.cnr,
      input.contact,
      input.channel,
      input.lang,
      input.relation ?? "self",
      input.ownerId ?? null,
      now,
      now,
    );
    return (await this.find(input.cnr, input.contact))!;
  },

  /** The reminders one person set up for one case. */
  async forOwner(ownerId: string, cnr: string): Promise<Subscription[]> {
    return (await (await store()).all("SELECT * FROM subscriptions WHERE owner_id = ? AND cnr = ? AND active = 1", ownerId, cnr)).map(mapSub);
  },

  async find(cnr: string, contact: string): Promise<Subscription | undefined> {
    const r = await (await store()).get("SELECT * FROM subscriptions WHERE cnr = ? AND contact = ?", cnr, contact);
    return r ? mapSub(r) : undefined;
  },

  async forCase(cnr: string): Promise<Subscription[]> {
    return (await (await store()).all("SELECT * FROM subscriptions WHERE cnr = ? AND active = 1", cnr)).map(mapSub);
  },

  async all(): Promise<Subscription[]> {
    return (await (await store()).all("SELECT * FROM subscriptions ORDER BY id DESC LIMIT 500")).map(mapSub);
  },

  /** Does this contact have any reminders set? */
  async hasAny(contact: string): Promise<boolean> {
    return Boolean(await (await store()).get("SELECT 1 AS x FROM subscriptions WHERE contact = ? LIMIT 1", contact));
  },

  /** "Delete my data": stop everything for a contact. */
  async removeContact(contact: string): Promise<number> {
    return (await store()).tx(async (db) => {
      await db.run("UPDATE outbox SET status = 'cancelled' WHERE contact = ? AND status = 'pending'", contact);
      return db.run("DELETE FROM subscriptions WHERE contact = ?", contact);
    });
  },
};

export const outbox = {
  /** Queue a message. A dedupe key (e.g. "reminder:CNR:contact:date") makes re-queueing a no-op. */
  async enqueue(input: {
    kind: OutboxKind;
    cnr: string;
    contact: string;
    channel: DeliveryChannel;
    lang: Lang;
    text: string;
    scheduledFor: string;
    dedupeKey?: string;
  }): Promise<OutboxItem | undefined> {
    const db = await store();
    const inserted = await db.get<{ id: unknown }>(
      `INSERT INTO outbox (kind, cnr, contact, channel, lang, text, dedupe_key, status, scheduled_for, attempts, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?) ON CONFLICT(dedupe_key) DO NOTHING RETURNING id`,
      input.kind,
      input.cnr,
      input.contact,
      input.channel,
      input.lang,
      input.text,
      input.dedupeKey ?? null,
      input.scheduledFor,
      nowIso(),
    );
    if (inserted) return this.get(num(inserted.id));
    if (!input.dedupeKey) return undefined;
    // Cancelled when the date moved away, and now the date is back: plan it again.
    await db.run(
      "UPDATE outbox SET status = 'pending', text = ?, channel = ?, lang = ?, scheduled_for = ?, attempts = 0, error = NULL WHERE dedupe_key = ? AND status = 'cancelled'",
      input.text,
      input.channel,
      input.lang,
      input.scheduledFor,
      input.dedupeKey,
    );
    const existing = await db.get("SELECT * FROM outbox WHERE dedupe_key = ?", input.dedupeKey);
    return existing ? toItem(existing) : undefined;
  },

  async get(id: number): Promise<OutboxItem | undefined> {
    const r = await (await store()).get("SELECT * FROM outbox WHERE id = ?", id);
    return r ? toItem(r) : undefined;
  },

  /** Claim due rows atomically (pending → sending) and return them. */
  async claimDue(limit = 20, now = nowIso()): Promise<OutboxItem[]> {
    const db = await store();
    const lock = db.kind === "postgres" ? "FOR UPDATE SKIP LOCKED" : "";
    const rows = await db.all(
      `UPDATE outbox SET status = 'sending', attempts = attempts + 1, claimed_at = ?
       WHERE id IN (SELECT id FROM outbox WHERE status = 'pending' AND scheduled_for <= ? ORDER BY scheduled_for LIMIT ? ${lock})
       AND status = 'pending' RETURNING *`,
      nowIso(),
      now,
      limit,
    );
    return rows.map(toItem).sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
  },

  /** Claim the due rows for one contact (pending → sending), oldest first. */
  async claimDueFor(contact: string, now = nowIso()): Promise<OutboxItem[]> {
    const rows = await (await store()).all(
      "UPDATE outbox SET status = 'sending', attempts = attempts + 1, claimed_at = ? WHERE contact = ? AND status = 'pending' AND scheduled_for <= ? RETURNING *",
      nowIso(),
      contact,
      now,
    );
    return rows.map(toItem).sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
  },

  /** Claim one row regardless of schedule ("Send now" in the console). */
  async claim(id: number): Promise<OutboxItem | undefined> {
    const r = await (await store()).get(
      "UPDATE outbox SET status = 'sending', attempts = attempts + 1, claimed_at = ? WHERE id = ? AND status IN ('pending', 'failed', 'simulated') RETURNING *",
      nowIso(),
      id,
    );
    return r ? toItem(r) : undefined;
  },

  /** Hand back a claimed row that was never tried (the dispatcher ran out of time). */
  async release(id: number): Promise<void> {
    await (await store()).run("UPDATE outbox SET status = 'pending', attempts = attempts - 1, claimed_at = NULL WHERE id = ? AND status = 'sending'", id);
  },

  /**
   * Rows left in 'sending' since before `claimedBefore`: the worker that
   * claimed them was killed or crashed mid-send. Back to the queue, so the
   * message still goes out (it may already have, once: better twice than
   * never for a hearing date); after three tries, failed.
   */
  async requeueStuck(claimedBefore: string): Promise<number> {
    // Rows claimed before claimed_at existed have none: their due time stands in.
    return (await store()).run(
      `UPDATE outbox SET status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'pending' END, claimed_at = NULL,
       error = 'interrupted while sending'
       WHERE status = 'sending' AND COALESCE(claimed_at, scheduled_for) < ?`,
      claimedBefore,
    );
  },

  async finish(id: number, result: { status: "sent" | "simulated" | "failed" | "pending" | "cancelled"; provider?: string; error?: string; retryAt?: string }): Promise<void> {
    const done = result.status === "sent" || result.status === "simulated";
    await (await store()).run(
      `UPDATE outbox SET status = ?, provider = COALESCE(?, provider), error = ?, sent_at = COALESCE(?, sent_at),
       scheduled_for = COALESCE(?, scheduled_for) WHERE id = ?`,
      result.status,
      result.provider ?? null,
      result.error ?? null,
      done ? nowIso() : null,
      result.retryAt ?? null,
      id,
    );
  },

  /**
   * Cancel what is still waiting to go out. `keepDate`: leave the ones written
   * for that hearing date (they are right), so re-planning twice for the same
   * new date (two subscribers' old reminders caught one after the other)
   * doesn't cancel what the first re-plan queued: their dedupe keys would
   * stop them being queued again.
   */
  async cancelPending(cnr: string, kind: OutboxKind, keepDate?: string): Promise<number> {
    const db = await store();
    if (!keepDate) return db.run("UPDATE outbox SET status = 'cancelled' WHERE cnr = ? AND kind = ? AND status = 'pending'", cnr, kind);
    return db.run(
      "UPDATE outbox SET status = 'cancelled' WHERE cnr = ? AND kind = ? AND status = 'pending' AND (dedupe_key IS NULL OR dedupe_key NOT LIKE ?)",
      cnr,
      kind,
      `%:${keepDate}`,
    );
  },

  /** Like cancelPending, for one contact only (one person's reminders follow their own date). */
  async cancelPendingFor(cnr: string, contact: string, kind: OutboxKind, keepDate?: string): Promise<number> {
    const db = await store();
    if (!keepDate) return db.run("UPDATE outbox SET status = 'cancelled' WHERE cnr = ? AND contact = ? AND kind = ? AND status = 'pending'", cnr, contact, kind);
    return db.run(
      "UPDATE outbox SET status = 'cancelled' WHERE cnr = ? AND contact = ? AND kind = ? AND status = 'pending' AND (dedupe_key IS NULL OR dedupe_key NOT LIKE ?)",
      cnr,
      contact,
      kind,
      `%:${keepDate}`,
    );
  },

  async list(opts: { status?: OutboxStatus; cnr?: string; limit?: number } = {}): Promise<OutboxItem[]> {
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
    const rows = await (await store()).all(`SELECT * FROM outbox ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY scheduled_for DESC LIMIT ?`, ...params);
    return rows.map(toItem);
  },

  async stats(): Promise<Record<OutboxStatus, number>> {
    const rows = await (await store()).all<{ status: OutboxStatus; n: unknown }>("SELECT status, COUNT(*) AS n FROM outbox GROUP BY status");
    const out: Record<OutboxStatus, number> = { pending: 0, sending: 0, sent: 0, simulated: 0, failed: 0, cancelled: 0 };
    for (const r of rows) out[r.status] = num(r.n);
    return out;
  },
};
