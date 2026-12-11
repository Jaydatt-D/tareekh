// A person's own cases: ones they added from a court paper or typed in,
// because the court records we reach don't have them. Private to that person
// (their browser, and a Telegram chat it is linked to); anyone else asking
// about the same CNR gets the court record. The case's progress comes from
// the person's diary, like any other case.

import type { CaseRecord } from "@/core/domain/types";
import { nowIso, store } from "@/platform/db";

export type MyCaseSource = "paper" | "typed" | "said";

type Row = { owner_id: string; cnr: string; record: string; source: string; created_at: string; updated_at: string };

function parse(row: Row | undefined): { record: CaseRecord; source: MyCaseSource } | undefined {
  if (!row) return undefined;
  try {
    const record = JSON.parse(row.record) as CaseRecord;
    return { record, source: row.source === "paper" || row.source === "said" ? row.source : "typed" };
  } catch {
    return undefined;
  }
}

export const myCases = {
  async put(ownerId: string, record: CaseRecord, source: MyCaseSource, now = nowIso()): Promise<void> {
    await (await store()).run(
      `INSERT INTO my_cases (owner_id, cnr, record, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(owner_id, cnr) DO UPDATE SET record = excluded.record, source = excluded.source, updated_at = excluded.updated_at`,
      ownerId,
      record.cnr,
      JSON.stringify(record),
      source,
      now,
      now,
    );
  },

  async get(ownerId: string, cnr: string): Promise<{ record: CaseRecord; source: MyCaseSource } | undefined> {
    return parse(await (await store()).get<Row>("SELECT * FROM my_cases WHERE owner_id = ? AND cnr = ?", ownerId, cnr));
  },

  async remove(ownerId: string, cnr: string): Promise<void> {
    await (await store()).run("DELETE FROM my_cases WHERE owner_id = ? AND cnr = ?", ownerId, cnr);
  },
};
