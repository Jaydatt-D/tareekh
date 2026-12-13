// What happened, in the person's own words: one note per person and case.
// Private to them; shown on their case page.

import { nowIso, store } from "@/platform/db";

export const STORY_MAX = 2000;

export const caseStories = {
  async get(ownerId: string, cnr: string): Promise<string | undefined> {
    const row = await (await store()).get<{ text: string }>("SELECT text FROM case_stories WHERE owner_id = ? AND cnr = ?", ownerId, cnr);
    return row?.text || undefined;
  },

  /** Empty text removes it. */
  async set(ownerId: string, cnr: string, text: string, now = nowIso()): Promise<void> {
    const db = await store();
    const clean = text.trim().slice(0, STORY_MAX);
    if (!clean) {
      await db.run("DELETE FROM case_stories WHERE owner_id = ? AND cnr = ?", ownerId, cnr);
      return;
    }
    await db.run(
      `INSERT INTO case_stories (owner_id, cnr, text, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(owner_id, cnr) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at`,
      ownerId,
      cnr,
      clean,
      now,
    );
  },
};
