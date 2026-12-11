// Each person's case file: every case they looked up, kept after their
// conversation is cleaned up, so "my old cases" still works.

import { nowIso, store } from "@/platform/db";

/** court: found in the court records; paper: read from a photo; said: as described. */
export type CaseFileSource = "court" | "paper" | "said";
export type CaseFileEntry = { cnr: string; title: string; court?: string; nextDate?: string; explanation?: string; source: CaseFileSource; lookedUpAt: string };

type Row = { cnr: string; title: string; court: string | null; next_date: string | null; last_explanation: string | null; source: string | null; looked_up_at: string };

export const caseFile = {
  async record(ownerId: string, e: Omit<CaseFileEntry, "lookedUpAt" | "source"> & { source?: CaseFileSource }, now = nowIso()): Promise<void> {
    await (await store()).run(
      `INSERT INTO case_file (owner_id, cnr, title, court, next_date, last_explanation, source, looked_up_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(owner_id, cnr) DO UPDATE SET title = excluded.title, court = excluded.court, next_date = excluded.next_date,
         last_explanation = excluded.last_explanation, source = excluded.source, looked_up_at = excluded.looked_up_at`,
      ownerId,
      e.cnr,
      e.title,
      e.court ?? null,
      e.nextDate ?? null,
      e.explanation ?? null,
      e.source ?? "court",
      now,
    );
  },

  /** The next date shown in My cases, after the person changed it (null: none, or decided). */
  async setNext(ownerId: string, cnr: string, nextDate: string | null): Promise<void> {
    await (await store()).run("UPDATE case_file SET next_date = ? WHERE owner_id = ? AND cnr = ?", nextDate, ownerId, cnr);
  },

  async remove(ownerId: string, cnr: string): Promise<void> {
    await (await store()).run("DELETE FROM case_file WHERE owner_id = ? AND cnr = ?", ownerId, cnr);
  },

  async get(ownerId: string, cnr: string): Promise<CaseFileEntry | undefined> {
    const row = await (await store()).get<Row>("SELECT * FROM case_file WHERE owner_id = ? AND cnr = ?", ownerId, cnr);
    return row ? toEntry(row) : undefined;
  },

  /** Newest first. */
  async list(ownerId: string, limit = 5): Promise<CaseFileEntry[]> {
    const rows = await (await store()).all<Row>("SELECT * FROM case_file WHERE owner_id = ? ORDER BY looked_up_at DESC LIMIT ?", ownerId, limit);
    return rows.map(toEntry);
  },
};

function toEntry(r: Row): CaseFileEntry {
  return {
    cnr: r.cnr,
    title: r.title,
    ...(r.court ? { court: r.court } : {}),
    ...(r.next_date ? { nextDate: r.next_date } : {}),
    ...(r.last_explanation ? { explanation: r.last_explanation } : {}),
    source: r.source === "paper" || r.source === "said" ? r.source : "court",
    lookedUpAt: r.looked_up_at,
  };
}
