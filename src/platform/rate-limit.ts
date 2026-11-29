// In-memory token buckets. Good enough for one container; behind a load
// balancer this moves to Redis with the same interface.

import { AppError } from "@/platform/errors";

type Bucket = { tokens: number; updated: number };

const g = globalThis as unknown as { __tareekhBuckets?: Map<string, Bucket> };
const buckets: Map<string, Bucket> = (g.__tareekhBuckets ??= new Map());

export type Limit = { capacity: number; perMinute: number };

export const LIMITS = {
  turnPerSession: { capacity: 30, perMinute: 30 },
  turnPerIp: { capacity: 120, perMinute: 120 },
  consolePerIp: { capacity: 240, perMinute: 240 },
  webhookPerIp: { capacity: 300, perMinute: 300 },
} satisfies Record<string, Limit>;

/** Returns true when the request may go ahead. */
export function take(key: string, limit: Limit, now = Date.now()): boolean {
  const b = buckets.get(key) ?? { tokens: limit.capacity, updated: now };
  const refill = ((now - b.updated) / 60_000) * limit.perMinute;
  b.tokens = Math.min(limit.capacity, b.tokens + refill);
  b.updated = now;
  const ok = b.tokens >= 1;
  if (ok) b.tokens -= 1;
  buckets.set(key, b);
  if (buckets.size > 50_000) {
    // Drop the oldest buckets so memory stays bounded.
    for (const k of [...buckets.keys()].slice(0, 10_000)) buckets.delete(k);
  }
  return ok;
}

export function enforce(key: string, limit: Limit): void {
  if (!take(key, limit)) throw new AppError("RATE_LIMITED");
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "local").trim();
}
