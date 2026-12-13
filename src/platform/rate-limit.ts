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
  // New photos cost a model call from a small daily allowance.
  photoPerSession: { capacity: 5, perMinute: 5 / 60 },
  photoPerClient: { capacity: 20, perMinute: 20 / 60 },
  offlinePackPerIp: { capacity: 20, perMinute: 20 },
  // Link codes, from one address whatever session ids it sends.
  linkPerIp: { capacity: 20, perMinute: 2 },
  // A CNR we haven't seen is a paid court lookup.
  caseLookupPerIp: { capacity: 30, perMinute: 10 },
  // Webhooks come from Telegram's servers, so they are
  // limited per chat or phone number, not per address. A person can't type
  // or tap faster than this.
  webhookPerChat: { capacity: 30, perMinute: 30 },
  // Open pages asking whether anything changed (every few seconds, many on one wifi).
  livePerIp: { capacity: 600, perMinute: 600 },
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

/** Would `take` allow a request now? Looks without using a token. */
export function hasToken(key: string, limit: Limit, now = Date.now()): boolean {
  const b = buckets.get(key);
  if (!b) return limit.capacity >= 1;
  return Math.min(limit.capacity, b.tokens + ((now - b.updated) / 60_000) * limit.perMinute) >= 1;
}

export function enforce(key: string, limit: Limit): void {
  if (!take(key, limit)) throw new AppError("RATE_LIMITED");
}

export function clientIp(req: Request): string {
  // The leftmost X-Forwarded-For entry is whatever the client sent; the
  // rightmost is the address our own proxy saw, so only that one is trusted.
  const fwd = req.headers.get("x-forwarded-for");
  const hops = fwd?.split(",").map((h) => h.trim()).filter(Boolean);
  return hops?.at(-1) ?? "local";
}
