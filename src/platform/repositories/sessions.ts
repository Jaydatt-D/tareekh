import { getDb, json, nowIso } from "@/platform/db";
import type { Channel, Lang, Session } from "@/core/domain/types";

export function newSession(id: string, channel: Channel, lang: Lang = "hi", phone?: string): Session {
  const now = nowIso();
  return {
    id,
    channel,
    lang,
    langPinned: false,
    stage: "idle",
    failures: 0,
    misses: 0,
    phone,
    turnCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export const sessions = {
  get(id: string): Session | undefined {
    const row = getDb().prepare("SELECT state_json FROM sessions WHERE id = ?").get(id) as { state_json: string } | undefined;
    return row ? json<Session | undefined>(row.state_json, undefined) : undefined;
  },

  getOrCreate(id: string, channel: Channel, lang?: Lang, phone?: string): Session {
    const existing = this.get(id);
    if (existing) {
      if (phone && !existing.phone) existing.phone = phone;
      existing.misses ??= 0;
      return existing;
    }
    return newSession(id, channel, lang, phone);
  },

  save(session: Session): void {
    session.updatedAt = nowIso();
    getDb()
      .prepare(
        `INSERT INTO sessions (id, channel, state_json, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`,
      )
      .run(session.id, session.channel, JSON.stringify(session), session.updatedAt);
  },

  delete(id: string): void {
    getDb().prepare("DELETE FROM sessions WHERE id = ?").run(id);
  },

  count(): number {
    return (getDb().prepare("SELECT COUNT(*) AS n FROM sessions").get() as { n: number }).n;
  },
};
