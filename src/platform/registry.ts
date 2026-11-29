// The Resilience Ladder.
//
// Every external capability (speech-to-text, text-to-speech, understanding,
// case data, messaging) is served by an ordered list of providers. A call
// walks the ladder: skip providers whose key is not set or whose circuit
// breaker is open, try the next one on failure, and report which provider
// answered. When every paid rung fails, the caller drops to its free floor
// (browser speech, rules, templates, cached or sample data, outbox simulation).
//
// Breaker: 3 consecutive failures open the circuit for 60 s; after that one
// trial call is allowed (half-open); success closes it again.

import { log, redact } from "@/platform/logger";

export type Capability = "stt" | "tts" | "llm" | "courts" | "messaging";

export type ProviderInfo = {
  id: string;
  label: string;
  capability: Capability;
  /** Env vars that turn this provider on, shown in the console when missing. */
  keys: string[];
  configured: () => boolean;
  /** Free providers (browser, rules, sample) are never "key not set". */
  free?: boolean;
  docs?: string;
};

type Stats = {
  calls: number;
  failures: number;
  consecutiveFailures: number;
  openUntil: number;
  lastError?: string;
  lastErrorAt?: string;
  lastLatencyMs?: number;
  lastSuccessAt?: string;
};

const FAILURE_THRESHOLD = 3;
const OPEN_MS = 60_000;

type RegistryState = { providers: Map<string, ProviderInfo>; stats: Map<string, Stats> };
const g = globalThis as unknown as { __tareekhRegistry?: RegistryState };
const state: RegistryState = (g.__tareekhRegistry ??= { providers: new Map(), stats: new Map() });

const keyOf = (cap: Capability, id: string) => `${cap}:${id}`;

function stats(cap: Capability, id: string): Stats {
  const k = keyOf(cap, id);
  let s = state.stats.get(k);
  if (!s) {
    s = { calls: 0, failures: 0, consecutiveFailures: 0, openUntil: 0 };
    state.stats.set(k, s);
  }
  return s;
}

export function registerProvider(info: ProviderInfo): void {
  state.providers.set(keyOf(info.capability, info.id), info);
}

export function isOpen(cap: Capability, id: string, now = Date.now()): boolean {
  return stats(cap, id).openUntil > now;
}

export function recordSuccess(cap: Capability, id: string, ms: number): void {
  const s = stats(cap, id);
  s.calls += 1;
  s.consecutiveFailures = 0;
  s.openUntil = 0;
  s.lastLatencyMs = ms;
  s.lastSuccessAt = new Date().toISOString();
}

export function recordFailure(cap: Capability, id: string, err: unknown, ms?: number): void {
  const s = stats(cap, id);
  s.calls += 1;
  s.failures += 1;
  s.consecutiveFailures += 1;
  s.lastError = redact(err instanceof Error ? err.message : String(err)).slice(0, 300);
  s.lastErrorAt = new Date().toISOString();
  if (ms !== undefined) s.lastLatencyMs = ms;
  if (s.consecutiveFailures >= FAILURE_THRESHOLD) {
    s.openUntil = Date.now() + OPEN_MS;
    log.warn("circuit opened", { component: "registry", capability: cap, provider: id, error: s.lastError });
  }
}

export type LadderResult<T> = { value: T; provider: string; ms: number; tried: string[] };

/**
 * Walk a ladder of providers. `attempt` returns a value, or null when the
 * provider had nothing useful (treated as a soft miss, not a failure), and
 * throws on real failures.
 */
export async function runLadder<T>(
  cap: Capability,
  order: string[],
  attempt: (providerId: string) => Promise<T | null>,
): Promise<LadderResult<T> | null> {
  const tried: string[] = [];
  for (const id of order) {
    const info = state.providers.get(keyOf(cap, id));
    if (!info || !info.configured() || isOpen(cap, id)) continue;
    tried.push(id);
    const started = Date.now();
    try {
      const value = await attempt(id);
      const ms = Date.now() - started;
      if (value === null || value === undefined) {
        recordSuccess(cap, id, ms);
        continue;
      }
      recordSuccess(cap, id, ms);
      return { value, provider: id, ms, tried };
    } catch (err) {
      const ms = Date.now() - started;
      recordFailure(cap, id, err, ms);
      log.warn("provider failed, trying next", { component: "registry", capability: cap, provider: id, ms, err });
    }
  }
  return null;
}

export type ProviderStatus = {
  id: string;
  label: string;
  capability: Capability;
  configured: boolean;
  free: boolean;
  state: "ready" | "key_not_set" | "circuit_open" | "degraded";
  keys: string[];
  calls: number;
  failures: number;
  lastError?: string;
  lastErrorAt?: string;
  lastLatencyMs?: number;
  docs?: string;
};

/** Everything the console and /api/v1/status show about the ladder. */
export function ladderStatus(orders: Partial<Record<Capability, string[]>> = {}): Record<Capability, ProviderStatus[]> {
  const out: Record<Capability, ProviderStatus[]> = { stt: [], tts: [], llm: [], courts: [], messaging: [] };
  for (const info of state.providers.values()) {
    const s = stats(info.capability, info.id);
    const configured = info.configured();
    const open = isOpen(info.capability, info.id);
    out[info.capability].push({
      id: info.id,
      label: info.label,
      capability: info.capability,
      configured,
      free: Boolean(info.free),
      state: !configured ? "key_not_set" : open ? "circuit_open" : s.consecutiveFailures > 0 ? "degraded" : "ready",
      keys: info.keys,
      calls: s.calls,
      failures: s.failures,
      lastError: s.lastError,
      lastErrorAt: s.lastErrorAt,
      lastLatencyMs: s.lastLatencyMs,
      docs: info.docs,
    });
  }
  for (const cap of Object.keys(out) as Capability[]) {
    const order = orders[cap];
    if (order) out[cap].sort((a, b) => rank(order, a.id) - rank(order, b.id));
  }
  return out;
}

function rank(order: string[], id: string): number {
  const i = order.indexOf(id);
  return i === -1 ? 999 : i;
}

/** The ladder without error text or call counts, for public pages and APIs. */
export function publicLadder(orders: Partial<Record<Capability, string[]>> = {}): Record<Capability, ProviderStatus[]> {
  const full = ladderStatus(orders);
  for (const list of Object.values(full)) {
    for (const p of list) {
      delete p.lastError;
      delete p.lastErrorAt;
      p.calls = 0;
      p.failures = 0;
      delete p.lastLatencyMs;
    }
  }
  return full;
}

/** Tests: forget breaker state. */
export function resetRegistryStats(): void {
  state.stats.clear();
}
