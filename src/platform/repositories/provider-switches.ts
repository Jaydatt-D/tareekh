// Paid rungs the operator switched off in the console, so a fallback can be
// shown live. Kept in the database because every server must see it; each
// server reads it at most every few seconds (syncSwitches).

import { nowIso, store } from "@/platform/db";
import { setSwitchedOff, type Capability } from "@/platform/registry";

export type Switch = { capability: Capability; id: string; offAt: string };

export const providerSwitches = {
  async list(): Promise<Switch[]> {
    const rows = await (await store()).all<{ capability: string; provider: string; off_at: string }>("SELECT capability, provider, off_at FROM provider_switches ORDER BY off_at");
    return rows.map((r) => ({ capability: r.capability as Capability, id: r.provider, offAt: r.off_at }));
  },
  async set(capability: Capability, id: string, on: boolean): Promise<void> {
    const db = await store();
    if (on) await db.run("DELETE FROM provider_switches WHERE capability = ? AND provider = ?", capability, id);
    else await db.run("INSERT INTO provider_switches (capability, provider, off_at) VALUES (?, ?, ?) ON CONFLICT (capability, provider) DO NOTHING", capability, id, nowIso());
    lastSync = 0;
    await syncSwitches();
  },
};

const FRESH_MS = 5_000;
let lastSync = 0;
let syncing: Promise<void> | undefined;

/** Bring this server's switches up to date, at most every 5 s. Never fails a call. */
export function syncSwitches(now = Date.now()): Promise<void> {
  if (now - lastSync < FRESH_MS) return Promise.resolve();
  syncing ??= providerSwitches
    .list()
    .then((list) => setSwitchedOff(list))
    .catch(() => undefined)
    .finally(() => {
      lastSync = Date.now();
      syncing = undefined;
    });
  return syncing;
}

/** Tests: read the switches again on the next call. */
export function resetSwitchSync(): void {
  lastSync = 0;
}
