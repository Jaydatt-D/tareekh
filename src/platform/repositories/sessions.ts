// Conversation state, one row per session (web tab, WhatsApp number, call),
// stored as JSON so the dialogue can grow without migrations.

import { json, nowIso, num, store } from "@/platform/db";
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
  async get(id: string): Promise<Session | undefined> {
    const row = await (await store()).get<{ state_json: string }>("SELECT state_json FROM sessions WHERE id = ?", id);
    return row ? json<Session | undefined>(row.state_json, undefined) : undefined;
  },

  async getOrCreate(id: string, channel: Channel, lang?: Lang, phone?: string): Promise<Session> {
    const existing = await this.get(id);
    if (existing) {
      if (phone && !existing.phone) existing.phone = phone;
      existing.misses ??= 0;
      return existing;
    }
    return newSession(id, channel, lang, phone);
  },

  async save(session: Session): Promise<void> {
    session.updatedAt = nowIso();
    await (await store()).run(
      `INSERT INTO sessions (id, channel, state_json, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`,
      session.id,
      session.channel,
      JSON.stringify(session),
      session.updatedAt,
    );
  },

  async delete(id: string): Promise<void> {
    await (await store()).run("DELETE FROM sessions WHERE id = ?", id);
  },

  async count(): Promise<number> {
    return num((await (await store()).get<{ n: unknown }>("SELECT COUNT(*) AS n FROM sessions"))?.n);
  },
};
