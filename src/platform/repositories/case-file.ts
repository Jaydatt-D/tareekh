// Each person's case file: every case they looked up, kept after their
// conversation is cleaned up, so "my old cases" still works.

import { nowIso, store } from "@/platform/db";

export type CaseFileEntry = { cnr: string; title: string; court?: string; nextDate?: string; explanation?: string; lookedUpAt: string };

type Row = { cnr: string; title: string; court: string | null; next_date: string | null; last_explanation: string | null; looked_up_at: string };

export const caseFile = {
  async record(ownerId: string, e: Omit<CaseFileEntry, "lookedUpAt">, now = nowIso()): Promise<void> {
    await (await store()).run(
      `INSERT INTO case_file (owner_id, cnr, title, court, next_date, last_explanation, looked_up_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(owner_id, cnr) DO UPDATE SET title = excluded.title, court = excluded.court, next_date = excluded.next_date,
         last_explanation = excluded.last_explanation, looked_up_at = excluded.looked_up_at`,
      ownerId,
      e.cnr,
      e.title,
      e.court ?? null,
      e.nextDate ?? null,
      e.explanation ?? null,
      now,
    );
  },

  /** Newest first. */
  async list(ownerId: string, limit = 5): Promise<CaseFileEntry[]> {
    const rows = await (await store()).all<Row>("SELECT * FROM case_file WHERE owner_id = ? ORDER BY looked_up_at DESC LIMIT ?", ownerId, limit);
    return rows.map((r) => ({
      cnr: r.cnr,
      title: r.title,
      ...(r.court ? { court: r.court } : {}),
      ...(r.next_date ? { nextDate: r.next_date } : {}),
      ...(r.last_explanation ? { explanation: r.last_explanation } : {}),
      lookedUpAt: r.looked_up_at,
    }));
  },
};
