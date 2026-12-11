// One row per person, keyed by their conversation id (tg-<chat> or the
// browser's session id). Kept by cleanup: it says how they like replies.

import { nowIso, store } from "@/platform/db";

export const people = {
  async prefersVoice(id: string): Promise<boolean> {
    const row = await (await store()).get<{ prefers_voice: unknown }>("SELECT prefers_voice FROM people WHERE id = ?", id);
    return Number(row?.prefers_voice ?? 0) === 1;
  },

  /** True after a voice note, false after typed text: replies follow the last way they spoke. */
  async setPrefersVoice(id: string, voice: boolean): Promise<void> {
    await (await store()).run(
      `INSERT INTO people (id, prefers_voice, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET prefers_voice = excluded.prefers_voice, updated_at = excluded.updated_at`,
      id,
      voice ? 1 : 0,
      nowIso(),
    );
  },
};
