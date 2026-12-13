// The case diary: each person's own notes on their case ("evidence happened
// today, next date 15 January"). Separate from the court record on purpose.
// What a lawyer sent and someone accepted (by_kind 'lawyer') belongs to the
// case, not the person: everyone with the case sees it and can change it.

import { STAGE_CODES, type StageCode } from "@/core/domain/types";
import { isOutcome, type DiaryBy, type DiaryDraft, type DiaryEntry } from "@/core/diary/overlay";
import { nowIso, store } from "@/platform/db";

/** At most this many entries per case: older ones are dropped. */
export const DIARY_MAX = 40;

type Row = {
  id: number | string;
  cnr: string;
  happened_on: string;
  stage: string | null;
  next_date: string | null;
  next_stage: string | null;
  note: string | null;
  outcome?: string | null;
  no_next?: number | string | null;
  by_kind: string;
  created_at: string;
};

export const isStageCode = (s: unknown): s is StageCode => typeof s === "string" && (STAGE_CODES as readonly string[]).includes(s);
const stageOf = (s: string | null): StageCode | undefined => (s && isStageCode(s) ? s : undefined);

function toEntry(r: Row): DiaryEntry {
  return {
    id: Number(r.id),
    cnr: r.cnr,
    createdAt: r.created_at,
    happenedOn: r.happened_on,
    ...(stageOf(r.stage) ? { stage: stageOf(r.stage) } : {}),
    ...(r.next_date ? { nextDate: r.next_date } : {}),
    ...(stageOf(r.next_stage) ? { nextStage: stageOf(r.next_stage) } : {}),
    ...(r.note ? { note: r.note } : {}),
    ...(isOutcome(r.outcome) ? { outcome: r.outcome } : {}),
    ...(Number(r.no_next) === 1 ? { noNext: true } : {}),
    by: r.by_kind === "said" || r.by_kind === "paper" || r.by_kind === "lawyer" ? r.by_kind : "typed",
  };
}

/** Whose entries a person may touch: their own, and with the case named, its lawyer's. */
function mine(ownerId: string, cnr?: string): { where: string; params: string[] } {
  return cnr ? { where: "(owner_id = ? OR (by_kind = 'lawyer' AND cnr = ?))", params: [ownerId, cnr] } : { where: "owner_id = ?", params: [ownerId] };
}

export const caseDiary = {
  async add(ownerId: string, cnr: string, d: DiaryDraft, by: DiaryBy, now = nowIso()): Promise<DiaryEntry> {
    const db = await store();
    const row = await db.get<{ id: number | string }>(
      `INSERT INTO case_diary (owner_id, cnr, happened_on, stage, next_date, next_stage, note, outcome, no_next, by_kind, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      ownerId,
      cnr,
      d.happenedOn,
      d.stage ?? null,
      d.nextDate ?? null,
      d.nextStage ?? null,
      d.note?.trim().slice(0, 200) || null,
      d.outcome ?? null,
      d.noNext ? 1 : 0,
      by,
      now,
    );
    // Keep the newest DIARY_MAX for this case.
    await db.run(
      `DELETE FROM case_diary WHERE owner_id = ? AND cnr = ? AND id NOT IN
        (SELECT id FROM case_diary WHERE owner_id = ? AND cnr = ? ORDER BY happened_on DESC, id DESC LIMIT ?)`,
      ownerId,
      cnr,
      ownerId,
      cnr,
      DIARY_MAX,
    );
    return toEntry({ id: row!.id, cnr, happened_on: d.happenedOn, stage: d.stage ?? null, next_date: d.nextDate ?? null, next_stage: d.nextStage ?? null, note: d.note?.trim().slice(0, 200) || null, outcome: d.outcome ?? null, no_next: d.noNext ? 1 : 0, by_kind: by, created_at: now });
  },

  /** One of the owner's own entries, or with `cnr`, a lawyer's entry on that case. */
  async get(ownerId: string, id: number, cnr?: string): Promise<DiaryEntry | undefined> {
    const m = mine(ownerId, cnr);
    const row = await (await store()).get<Row>(`SELECT * FROM case_diary WHERE ${m.where} AND id = ?`, ...m.params, id);
    return row ? toEntry(row) : undefined;
  },

  /** Change one of the owner's own entries. Resolves to the entry as saved, or undefined if it isn't theirs. */
  async update(ownerId: string, id: number, d: DiaryDraft, cnr?: string): Promise<DiaryEntry | undefined> {
    const db = await store();
    const m = mine(ownerId, cnr);
    const changed = await db.run(
      `UPDATE case_diary SET happened_on = ?, stage = ?, next_date = ?, next_stage = ?, note = ?, outcome = ?, no_next = ? WHERE ${m.where} AND id = ?`,
      d.happenedOn,
      d.stage ?? null,
      d.nextDate ?? null,
      d.nextStage ?? null,
      d.note?.trim().slice(0, 200) || null,
      d.outcome ?? null,
      d.noNext ? 1 : 0,
      ...m.params,
      id,
    );
    return changed > 0 ? caseDiary.get(ownerId, id, cnr) : undefined;
  },

  /** The owner's own entries and the case's lawyer entries, oldest first. */
  async list(ownerId: string, cnr: string): Promise<DiaryEntry[]> {
    const rows = await (await store()).all<Row>("SELECT * FROM case_diary WHERE cnr = ? AND (owner_id = ? OR by_kind = 'lawyer') ORDER BY happened_on, id", cnr, ownerId);
    return rows.map(toEntry);
  },

  /** The owner's own entry, or with `cnr`, a lawyer's entry on that case. Resolves to whether one was removed. */
  async remove(ownerId: string, id: number, cnr?: string): Promise<boolean> {
    const m = mine(ownerId, cnr);
    return (await (await store()).run(`DELETE FROM case_diary WHERE ${m.where} AND id = ?`, ...m.params, id)) > 0;
  },

  async removeCase(ownerId: string, cnr: string): Promise<number> {
    return (await store()).run("DELETE FROM case_diary WHERE owner_id = ? AND cnr = ?", ownerId, cnr);
  },
};
