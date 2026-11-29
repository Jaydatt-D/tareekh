import crypto from "node:crypto";
import { getDb, json, nowIso, tx } from "@/platform/db";
import type { CaseRecord } from "@/core/domain/types";

export type StoredCase = {
  record: CaseRecord;
  tracked: boolean;
  firstSeenAt: string;
  updatedAt: string;
};

export type CaseEvent = {
  id: number;
  cnr: string;
  type: "first_seen" | "next_date_changed" | "new_hearing" | "new_order" | "disposed" | "stage_changed";
  payload: Record<string, unknown>;
  detectedAt: string;
};

type CaseRow = { record_json: string; tracked: number; first_seen_at: string; updated_at: string };

function toStored(row: CaseRow): StoredCase {
  return {
    record: json<CaseRecord>(row.record_json, null as unknown as CaseRecord),
    tracked: Boolean(row.tracked),
    firstSeenAt: row.first_seen_at,
    updatedAt: row.updated_at,
  };
}

/** Hash of the parts of a record that matter for change detection (not observedAt). */
export function recordHash(r: CaseRecord): string {
  const essence = {
    next: r.nextHearing ?? null,
    hearings: r.hearings.map((h) => [h.date, h.purposeRaw, h.stage]),
    orders: r.orders.map((o) => [o.date, o.kind, o.number ?? ""]),
    status: r.status,
  };
  return crypto.createHash("sha1").update(JSON.stringify(essence)).digest("hex");
}

export const cases = {
  get(cnr: string): StoredCase | undefined {
    const row = getDb()
      .prepare("SELECT record_json, tracked, first_seen_at, updated_at FROM cases WHERE cnr = ?")
      .get(cnr) as CaseRow | undefined;
    return row ? toStored(row) : undefined;
  },

  /**
   * Save the latest record and a snapshot when it changed.
   * Returns the previous record (if any) so callers can diff it.
   */
  upsert(record: CaseRecord, opts: { track?: boolean } = {}): { previous?: CaseRecord; changed: boolean } {
    return tx((db) => {
      const now = nowIso();
      const prevRow = db.prepare("SELECT record_json, tracked FROM cases WHERE cnr = ?").get(record.cnr) as
        | { record_json: string; tracked: number }
        | undefined;
      const previous = prevRow ? json<CaseRecord | undefined>(prevRow.record_json, undefined) : undefined;
      const hash = recordHash(record);
      const lastSnap = db.prepare("SELECT hash FROM case_snapshots WHERE cnr = ? ORDER BY id DESC LIMIT 1").get(record.cnr) as
        | { hash: string }
        | undefined;
      const changed = lastSnap?.hash !== hash;
      const tracked = opts.track || Boolean(prevRow?.tracked) ? 1 : 0;
      db.prepare(
        `INSERT INTO cases (cnr, record_json, source_kind, provider, observed_at, next_date, stage, disposed, tracked, first_seen_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(cnr) DO UPDATE SET record_json = excluded.record_json, source_kind = excluded.source_kind,
           provider = excluded.provider, observed_at = excluded.observed_at, next_date = excluded.next_date,
           stage = excluded.stage, disposed = excluded.disposed, tracked = excluded.tracked, updated_at = excluded.updated_at`,
      ).run(
        record.cnr,
        JSON.stringify(record),
        record.source.kind,
        record.source.provider,
        record.source.observedAt,
        record.nextHearing?.date ?? null,
        record.nextHearing?.stage ?? record.hearings.at(-1)?.stage ?? null,
        record.status.disposed ? 1 : 0,
        tracked,
        now,
        now,
      );
      if (changed) {
        db.prepare("INSERT INTO case_snapshots (cnr, hash, record_json, observed_at) VALUES (?, ?, ?, ?)").run(
          record.cnr,
          hash,
          JSON.stringify(record),
          record.source.observedAt,
        );
      }
      return { previous, changed };
    });
  },

  setTracked(cnr: string, tracked: boolean): void {
    getDb().prepare("UPDATE cases SET tracked = ? WHERE cnr = ?").run(tracked ? 1 : 0, cnr);
  },

  list(opts: { trackedOnly?: boolean; limit?: number } = {}): StoredCase[] {
    const rows = getDb()
      .prepare(
        `SELECT record_json, tracked, first_seen_at, updated_at FROM cases
         ${opts.trackedOnly ? "WHERE tracked = 1" : ""}
         ORDER BY CASE WHEN next_date IS NULL THEN 1 ELSE 0 END, next_date ASC LIMIT ?`,
      )
      .all(opts.limit ?? 500) as CaseRow[];
    return rows.map(toStored);
  },

  count(): { total: number; tracked: number; upcoming7d: number } {
    const today = new Date().toISOString().slice(0, 10);
    const week = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const db = getDb();
    const total = (db.prepare("SELECT COUNT(*) AS n FROM cases").get() as { n: number }).n;
    const tracked = (db.prepare("SELECT COUNT(*) AS n FROM cases WHERE tracked = 1").get() as { n: number }).n;
    const upcoming7d = (
      db.prepare("SELECT COUNT(*) AS n FROM cases WHERE tracked = 1 AND next_date >= ? AND next_date <= ?").get(today, week) as {
        n: number;
      }
    ).n;
    return { total, tracked, upcoming7d };
  },

  addEvent(cnr: string, type: CaseEvent["type"], payload: Record<string, unknown>): void {
    getDb()
      .prepare("INSERT INTO case_events (cnr, type, payload_json, detected_at) VALUES (?, ?, ?, ?)")
      .run(cnr, type, JSON.stringify(payload), nowIso());
  },

  events(opts: { cnr?: string; limit?: number } = {}): CaseEvent[] {
    const rows = getDb()
      .prepare(
        `SELECT id, cnr, type, payload_json, detected_at FROM case_events ${opts.cnr ? "WHERE cnr = ?" : ""} ORDER BY id DESC LIMIT ?`,
      )
      .all(...(opts.cnr ? [opts.cnr, opts.limit ?? 100] : [opts.limit ?? 100])) as {
      id: number;
      cnr: string;
      type: CaseEvent["type"];
      payload_json: string;
      detected_at: string;
    }[];
    return rows.map((r) => ({ id: r.id, cnr: r.cnr, type: r.type, payload: json(r.payload_json, {}), detectedAt: r.detected_at }));
  },

  snapshotCount(cnr: string): number {
    return (getDb().prepare("SELECT COUNT(*) AS n FROM case_snapshots WHERE cnr = ?").get(cnr) as { n: number }).n;
  },
};
