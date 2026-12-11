// Cases Tareekh has seen: the latest record, a snapshot whenever it changes
// (Case Watch diffs these), and the change events it found.

import { addDays, todayIst } from "@/core/speech/format";
import crypto from "node:crypto";
import { json, nowIso, num, store } from "@/platform/db";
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
    tracked: Boolean(num(row.tracked)),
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
  async get(cnr: string): Promise<StoredCase | undefined> {
    const row = await (await store()).get<CaseRow>("SELECT record_json, tracked, first_seen_at, updated_at FROM cases WHERE cnr = ?", cnr);
    return row ? toStored(row) : undefined;
  },

  /**
   * Save the latest record and a snapshot when it changed.
   * Returns the previous record (if any) so callers can diff it.
   */
  async upsert(record: CaseRecord, opts: { track?: boolean } = {}): Promise<{ previous?: CaseRecord; changed: boolean }> {
    return (await store()).tx(async (db) => {
      const now = nowIso();
      const prevRow = await db.get<{ record_json: string; tracked: number }>("SELECT record_json, tracked FROM cases WHERE cnr = ?", record.cnr);
      const previous = prevRow ? json<CaseRecord | undefined>(prevRow.record_json, undefined) : undefined;
      const hash = recordHash(record);
      const lastSnap = await db.get<{ hash: string }>("SELECT hash FROM case_snapshots WHERE cnr = ? ORDER BY id DESC LIMIT 1", record.cnr);
      const changed = lastSnap?.hash !== hash;
      const tracked = opts.track || Boolean(num(prevRow?.tracked)) ? 1 : 0;
      await db.run(
        `INSERT INTO cases (cnr, record_json, source_kind, provider, observed_at, next_date, stage, disposed, tracked, first_seen_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(cnr) DO UPDATE SET record_json = excluded.record_json, source_kind = excluded.source_kind,
           provider = excluded.provider, observed_at = excluded.observed_at, next_date = excluded.next_date,
           stage = excluded.stage, disposed = excluded.disposed, tracked = excluded.tracked, updated_at = excluded.updated_at`,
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
        await db.run("INSERT INTO case_snapshots (cnr, hash, record_json, observed_at) VALUES (?, ?, ?, ?)", record.cnr, hash, JSON.stringify(record), record.source.observedAt);
      }
      return { previous, changed };
    });
  },

  async setTracked(cnr: string, tracked: boolean): Promise<void> {
    await (await store()).run("UPDATE cases SET tracked = ? WHERE cnr = ?", tracked ? 1 : 0, cnr);
  },

  async list(opts: { trackedOnly?: boolean; limit?: number } = {}): Promise<StoredCase[]> {
    const rows = await (await store()).all<CaseRow>(
      `SELECT record_json, tracked, first_seen_at, updated_at FROM cases
       ${opts.trackedOnly ? "WHERE tracked = 1" : ""}
       ORDER BY CASE WHEN next_date IS NULL THEN 1 ELSE 0 END, next_date ASC LIMIT ?`,
      opts.limit ?? 500,
    );
    return rows.map(toStored);
  },

  /**
   * The cases Case Watch should refresh: tracked, still pending, from the
   * court records (not the sample set) and with someone still subscribed.
   * The one checked longest ago comes first, so a run cut short by its time
   * budget is picked up where it left off by the next.
   */
  async toWatch(limit = 500): Promise<StoredCase[]> {
    const rows = await (await store()).all<CaseRow>(
      `SELECT record_json, tracked, first_seen_at, updated_at FROM cases
       WHERE tracked = 1 AND disposed = 0 AND source_kind <> 'sample'
         AND EXISTS (SELECT 1 FROM subscriptions s WHERE s.cnr = cases.cnr AND s.active = 1)
       ORDER BY updated_at ASC LIMIT ?`,
      limit,
    );
    return rows.map(toStored);
  },

  async count(): Promise<{ total: number; tracked: number; upcoming7d: number }> {
    // Hearing dates are India's dates: just after midnight IST, UTC is still on yesterday.
    const today = todayIst();
    const week = addDays(today, 7);
    const db = await store();
    const n = async (sql: string, ...p: string[]) => num((await db.get<{ n: unknown }>(sql, ...p))?.n);
    return {
      total: await n("SELECT COUNT(*) AS n FROM cases"),
      tracked: await n("SELECT COUNT(*) AS n FROM cases WHERE tracked = 1"),
      upcoming7d: await n("SELECT COUNT(*) AS n FROM cases WHERE tracked = 1 AND next_date >= ? AND next_date <= ?", today, week),
    };
  },

  async addEvent(cnr: string, type: CaseEvent["type"], payload: Record<string, unknown>): Promise<void> {
    await (await store()).run("INSERT INTO case_events (cnr, type, payload_json, detected_at) VALUES (?, ?, ?, ?)", cnr, type, JSON.stringify(payload), nowIso());
  },

  async events(opts: { cnr?: string; limit?: number } = {}): Promise<CaseEvent[]> {
    const rows = await (await store()).all<{ id: unknown; cnr: string; type: CaseEvent["type"]; payload_json: string; detected_at: string }>(
      `SELECT id, cnr, type, payload_json, detected_at FROM case_events ${opts.cnr ? "WHERE cnr = ?" : ""} ORDER BY id DESC LIMIT ?`,
      ...(opts.cnr ? [opts.cnr, opts.limit ?? 100] : [opts.limit ?? 100]),
    );
    return rows.map((r) => ({ id: num(r.id), cnr: r.cnr, type: r.type, payload: json(r.payload_json, {}), detectedAt: r.detected_at }));
  },

  async snapshotCount(cnr: string): Promise<number> {
    return num((await (await store()).get<{ n: unknown }>("SELECT COUNT(*) AS n FROM case_snapshots WHERE cnr = ?", cnr))?.n);
  },
};
