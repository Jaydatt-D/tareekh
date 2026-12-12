// Calls to each paid service, counted per UTC day: the console's API usage
// page compares them with what each service says is left. Kept 90 days.

import { num, store } from "@/platform/db";

export type UsageEvent = { provider: string; capability: string; ok: boolean; error?: string; units?: number };
export type UsageRow = { provider: string; capability: string; calls: number; failures: number; units: number; lastError?: string; lastErrorAt?: string };

const dayOf = (d: Date) => d.toISOString().slice(0, 10);

export const usage = {
  /** One call, good or failed. */
  async count(e: UsageEvent, now = new Date()): Promise<void> {
    const failed = e.ok ? 0 : 1;
    await (await store()).run(
      `INSERT INTO usage_daily (day, provider, capability, calls, failures, units, last_error, last_error_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?)
       ON CONFLICT(day, provider, capability) DO UPDATE SET
         calls = usage_daily.calls + 1,
         failures = usage_daily.failures + excluded.failures,
         units = usage_daily.units + excluded.units,
         last_error = COALESCE(excluded.last_error, usage_daily.last_error),
         last_error_at = COALESCE(excluded.last_error_at, usage_daily.last_error_at)`,
      dayOf(now),
      e.provider,
      e.capability,
      failed,
      e.units ?? 0,
      e.ok ? null : (e.error ?? "failed").slice(0, 300),
      e.ok ? null : now.toISOString(),
    );
  },

  /** Characters spoken (or other units) for a call already counted. */
  async addUnits(provider: string, capability: string, units: number, now = new Date()): Promise<void> {
    if (!(units > 0)) return;
    await (await store()).run(
      `INSERT INTO usage_daily (day, provider, capability, calls, failures, units) VALUES (?, ?, ?, 0, 0, ?)
       ON CONFLICT(day, provider, capability) DO UPDATE SET units = usage_daily.units + excluded.units`,
      dayOf(now),
      provider,
      capability,
      units,
    );
  },

  /** Calls per provider per UTC day over the last `days` days, for the charts. */
  async byDay(days: number, now = new Date()): Promise<{ day: string; provider: string; calls: number; failures: number }[]> {
    const from = new Date(now.getTime() - (days - 1) * 86_400_000);
    const rows = await (await store()).all<Record<string, unknown>>(
      "SELECT day, provider, SUM(calls) AS calls, SUM(failures) AS failures FROM usage_daily WHERE day >= ? AND day <= ? GROUP BY day, provider ORDER BY day",
      dayOf(from),
      dayOf(now),
    );
    return rows.map((r) => ({ day: String(r.day), provider: String(r.provider), calls: num(r.calls), failures: num(r.failures) }));
  },

  /** Totals over the last `days` days, today included. */
  async summary(days: number, now = new Date()): Promise<UsageRow[]> {
    const from = new Date(now.getTime() - (days - 1) * 86_400_000);
    const rows = await (await store()).all<Record<string, unknown>>(
      `SELECT provider, capability, SUM(calls) AS calls, SUM(failures) AS failures, SUM(units) AS units, MAX(last_error_at) AS last_error_at
       FROM usage_daily WHERE day >= ? AND day <= ? GROUP BY provider, capability ORDER BY provider, capability`,
      dayOf(from),
      dayOf(now),
    );
    const out: UsageRow[] = [];
    for (const r of rows) {
      const at = r.last_error_at ? String(r.last_error_at) : undefined;
      const last = at
        ? await (await store()).get<{ last_error: unknown }>(
            "SELECT last_error FROM usage_daily WHERE provider = ? AND capability = ? AND last_error_at = ?",
            String(r.provider),
            String(r.capability),
            at,
          )
        : undefined;
      out.push({
        provider: String(r.provider),
        capability: String(r.capability),
        calls: num(r.calls),
        failures: num(r.failures),
        units: num(r.units),
        ...(last?.last_error ? { lastError: String(last.last_error), lastErrorAt: at } : {}),
      });
    }
    return out;
  },
};
