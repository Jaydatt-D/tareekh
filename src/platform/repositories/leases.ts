// Leases: "only one worker at a time does this". Case Watch polls court
// sites, so with several workers only the lease holder runs it. A lease is
// taken when it has expired (or already belongs to the caller) and renewed
// on every run; if its worker dies, another takes over after the TTL.

import { store } from "@/platform/db";

export const leases = {
  async acquire(name: string, holder: string, ttlMs: number, now: Date = new Date()): Promise<boolean> {
    const expires = new Date(now.getTime() + ttlMs).toISOString();
    const row = await (await store()).get<{ holder: string }>(
      `INSERT INTO leases (name, holder, expires_at) VALUES (?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET holder = excluded.holder, expires_at = excluded.expires_at
       WHERE leases.expires_at < ? OR leases.holder = excluded.holder
       RETURNING holder`,
      name,
      holder,
      expires,
      now.toISOString(),
    );
    return row?.holder === holder;
  },

  /** Removes expired leases whose names start with a prefix. */
  async sweep(prefix: string, now: Date = new Date()): Promise<number> {
    return (await store()).run("DELETE FROM leases WHERE name LIKE ? AND expires_at < ?", `${prefix}%`, now.toISOString());
  },

  async release(name: string, holder: string): Promise<void> {
    await (await store()).run("DELETE FROM leases WHERE name = ? AND holder = ?", name, holder);
  },
};
