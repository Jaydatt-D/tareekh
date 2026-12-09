// What a photo said, kept by the photo's fingerprint (sha-256 of its bytes),
// so the same photo sent again costs no second model call.

import type { NoticeReading } from "@/ports";
import { store, nowIso } from "@/platform/db";

export const photoReadings = {
  async get(hash: string): Promise<NoticeReading | undefined> {
    const r = await (await store()).get<{ reading_json: string }>("SELECT reading_json FROM photo_readings WHERE hash = ?", hash);
    return r ? (JSON.parse(r.reading_json) as NoticeReading) : undefined;
  },

  async put(hash: string, reading: NoticeReading): Promise<void> {
    await (await store()).run(
      "INSERT INTO photo_readings (hash, reading_json, created_at) VALUES (?, ?, ?) ON CONFLICT(hash) DO NOTHING",
      hash,
      JSON.stringify(reading),
      nowIso(),
    );
  },
};
