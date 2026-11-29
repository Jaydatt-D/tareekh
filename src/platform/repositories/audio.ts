// Synthesised speech, kept in the database (not on local disk) so that any
// web server can answer /api/audio/{id}: Twilio fetches reply audio from
// whichever server the load balancer picks. Ids are content hashes.

import { nowIso, store } from "@/platform/db";

export type StoredAudio = { data: Buffer; mime: string };

export const audioStore = {
  async get(id: string): Promise<StoredAudio | undefined> {
    const r = await (await store()).get<{ data: Uint8Array; mime: string }>("SELECT data, mime FROM audio_cache WHERE id = ?", id);
    return r ? { data: Buffer.from(r.data), mime: r.mime } : undefined;
  },

  async has(id: string): Promise<boolean> {
    return Boolean(await (await store()).get("SELECT 1 AS ok FROM audio_cache WHERE id = ?", id));
  },

  async put(id: string, data: Buffer, mime: string): Promise<void> {
    await (await store()).run("INSERT INTO audio_cache (id, mime, data, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", id, mime, new Uint8Array(data), nowIso());
  },
};
