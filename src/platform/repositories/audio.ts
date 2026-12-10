// Synthesised speech, kept in the database (not on local disk) so that any
// web server can answer /api/audio/{id}: Twilio fetches reply audio from
// whichever server the load balancer picks. Ids are content hashes.
//
// Fixed phrases are kept (expires_at NULL); one-off replies carry an expiry a
// day out (see core/speech/fixed-phrases) and are never served after it.

import { store } from "@/platform/db";

export type StoredAudio = { data: Buffer; mime: string };

const LIVE = "(expires_at IS NULL OR expires_at > ?)";

export const audioStore = {
  async get(id: string, now = new Date()): Promise<StoredAudio | undefined> {
    const r = await (await store()).get<{ data: Uint8Array; mime: string }>(`SELECT data, mime FROM audio_cache WHERE id = ? AND ${LIVE}`, id, now.toISOString());
    return r ? { data: Buffer.from(r.data), mime: r.mime } : undefined;
  },

  async has(id: string, now = new Date()): Promise<boolean> {
    return Boolean(await (await store()).get(`SELECT 1 AS ok FROM audio_cache WHERE id = ? AND ${LIVE}`, id, now.toISOString()));
  },

  /** expiresAt: null keeps the clip (a fixed phrase); otherwise an ISO time. */
  async put(id: string, data: Buffer, mime: string, expiresAt: string | null): Promise<void> {
    const now = new Date().toISOString();
    // An expired copy may still be there until cleanup: replace it.
    await (await store()).run(
      "INSERT INTO audio_cache (id, mime, data, created_at, expires_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET mime = excluded.mime, data = excluded.data, created_at = excluded.created_at, expires_at = excluded.expires_at",
      id,
      mime,
      new Uint8Array(data),
      now,
      expiresAt,
    );
  },

  /**
   * Delete expired clips; returns how many. Whether a clip is kept was
   * decided when it was made, so this does not depend on the voice settings
   * of whichever server runs it.
   */
  async purge(now = new Date()): Promise<number> {
    return (await store()).run("DELETE FROM audio_cache WHERE expires_at IS NOT NULL AND expires_at <= ?", now.toISOString());
  },
};
