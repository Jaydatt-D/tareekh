// The Saathi queue: things a person could not do alone (find their CNR, get
// legal-aid help) are handed to a volunteer through the console.

import { json, nowIso, num, store } from "@/platform/db";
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
    id: num(r.id),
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
  async create(input: { sessionId?: string; kind: AssistKind; lang: Lang; contact?: string; details: Record<string, unknown> }): Promise<AssistRequest> {
    const now = nowIso();
    const db = await store();
    // One open request per session and kind is enough.
    if (input.sessionId) {
      const open = await db.get("SELECT * FROM assist_requests WHERE session_id = ? AND kind = ? AND status = 'open'", input.sessionId, input.kind);
      if (open) return map(open);
    }
    const row = await db.get<{ id: unknown }>(
      `INSERT INTO assist_requests (session_id, kind, lang, contact, details_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'open', ?, ?) RETURNING id`,
      input.sessionId ?? null,
      input.kind,
      input.lang,
      input.contact ?? null,
      JSON.stringify(input.details),
      now,
      now,
    );
    return (await this.get(num(row?.id)))!;
  },

  async get(id: number): Promise<AssistRequest | undefined> {
    const r = await (await store()).get("SELECT * FROM assist_requests WHERE id = ?", id);
    return r ? map(r) : undefined;
  },

  async list(status?: AssistStatus): Promise<AssistRequest[]> {
    const db = await store();
    const rows = status
      ? await db.all("SELECT * FROM assist_requests WHERE status = ? ORDER BY id DESC LIMIT 200", status)
      : await db.all("SELECT * FROM assist_requests ORDER BY id DESC LIMIT 200");
    return rows.map(map);
  },

  async resolve(id: number, input: { status: AssistStatus; resolvedCnr?: string; note?: string }): Promise<AssistRequest | undefined> {
    await (await store()).run(
      "UPDATE assist_requests SET status = ?, resolved_cnr = ?, note = ?, updated_at = ? WHERE id = ?",
      input.status,
      input.resolvedCnr ?? null,
      input.note ?? null,
      nowIso(),
      id,
    );
    return this.get(id);
  },

  async openCount(): Promise<number> {
    return num((await (await store()).get<{ n: unknown }>("SELECT COUNT(*) AS n FROM assist_requests WHERE status = 'open'"))?.n);
  },
};
