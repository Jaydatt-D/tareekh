// The Saathi queue: things a person could not do alone (find their CNR, get
// legal-aid help) are handed to a volunteer through the console.

import { getDb, json, nowIso } from "@/platform/db";
import type { Lang } from "@/core/domain/types";

export type AssistKind = "find_case" | "legal_aid";
export type AssistStatus = "open" | "resolved" | "closed";

export type AssistRequest = {
  id: number;
  sessionId?: string;
  kind: AssistKind;
  lang: Lang;
  contact?: string;
  details: Record<string, unknown>;
  status: AssistStatus;
  resolvedCnr?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
};

function map(r: Record<string, unknown>): AssistRequest {
  return {
    id: Number(r.id),
    sessionId: (r.session_id as string | null) ?? undefined,
    kind: r.kind as AssistKind,
    lang: r.lang as Lang,
    contact: (r.contact as string | null) ?? undefined,
    details: json(r.details_json, {}),
    status: r.status as AssistStatus,
    resolvedCnr: (r.resolved_cnr as string | null) ?? undefined,
    note: (r.note as string | null) ?? undefined,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export const assist = {
  create(input: { sessionId?: string; kind: AssistKind; lang: Lang; contact?: string; details: Record<string, unknown> }): AssistRequest {
    const now = nowIso();
    const db = getDb();
    // One open request per session and kind is enough.
    if (input.sessionId) {
      const open = db
        .prepare("SELECT * FROM assist_requests WHERE session_id = ? AND kind = ? AND status = 'open'")
        .get(input.sessionId, input.kind) as Record<string, unknown> | undefined;
      if (open) return map(open);
    }
    const res = db
      .prepare(
        `INSERT INTO assist_requests (session_id, kind, lang, contact, details_json, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
      )
      .run(input.sessionId ?? null, input.kind, input.lang, input.contact ?? null, JSON.stringify(input.details), now, now);
    return this.get(Number(res.lastInsertRowid))!;
  },

  get(id: number): AssistRequest | undefined {
    const r = getDb().prepare("SELECT * FROM assist_requests WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    return r ? map(r) : undefined;
  },

  list(status?: AssistStatus): AssistRequest[] {
    const rows = (
      status
        ? getDb().prepare("SELECT * FROM assist_requests WHERE status = ? ORDER BY id DESC LIMIT 200").all(status)
        : getDb().prepare("SELECT * FROM assist_requests ORDER BY id DESC LIMIT 200").all()
    ) as Record<string, unknown>[];
    return rows.map(map);
  },

  resolve(id: number, input: { status: AssistStatus; resolvedCnr?: string; note?: string }): AssistRequest | undefined {
    getDb()
      .prepare("UPDATE assist_requests SET status = ?, resolved_cnr = ?, note = ?, updated_at = ? WHERE id = ?")
      .run(input.status, input.resolvedCnr ?? null, input.note ?? null, nowIso(), id);
    return this.get(id);
  },

  openCount(): number {
    return (getDb().prepare("SELECT COUNT(*) AS n FROM assist_requests WHERE status = 'open'").get() as { n: number }).n;
  },
};
