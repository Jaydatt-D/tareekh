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
//
// Speech uses the hedged walk (runHedged): someone is waiting in silence, so a
// provider that is merely slow must not hold up the turn. If it has not
// answered within hedgeMs, the next rung starts alongside it and the first good
// answer wins; deadlineMs bounds the whole walk.

import { currentContext, log, redact } from "@/platform/logger";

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

type RegistryState = { providers: Map<string, ProviderInfo>; stats: Map<string, Stats>; off?: Set<string> };
const g = globalThis as unknown as { __tareekhRegistry?: RegistryState };
const state: RegistryState = (g.__tareekhRegistry ??= { providers: new Map(), stats: new Map() });
state.off ??= new Set();
const off = state.off;

const keyOf = (cap: Capability, id: string) => `${cap}:${id}`;

/**
 * Providers the operator switched off in the console (to show a fallback
 * live). A switched-off rung is skipped as if its key were not set; the free
 * floor can't be switched off.
 */
export function setSwitchedOff(list: { capability: Capability; id: string }[]): void {
  off.clear();
  for (const p of list) off.add(keyOf(p.capability, p.id));
}
export function isSwitchedOff(cap: Capability, id: string): boolean {
  return off.has(keyOf(cap, id));
}
/** Paid rungs only: the free floor always answers. */
export function canSwitchOff(cap: Capability, id: string): boolean {
  const info = state.providers.get(keyOf(cap, id));
  return Boolean(info && !info.free && info.keys.length > 0);
}

/**
 * Note on the current request that a rung later than the first answered (or
 * none did), so the reply can say a backup was used. `passed`: rungs ahead
 * of it that are set up but didn't answer (switched off, paused, failed, slow).
 */
function noteFallback(cap: Capability, order: string[], provider: string | null): void {
  const ctx = currentContext();
  if (!ctx) return;
  const upTo = provider === null ? order.length : order.indexOf(provider);
  const passed = order.slice(0, Math.max(0, upTo)).filter((id) => state.providers.get(keyOf(cap, id))?.configured());
  if (!passed.length) return;
  (ctx.fallbacks ??= []).push({ capability: cap, provider, passed: [...new Set(passed)] });
}

function stats(cap: Capability, id: string): Stats {
  const k = keyOf(cap, id);
  let s = state.stats.get(k);
  if (!s) {
    s = { calls: 0, failures: 0, consecutiveFailures: 0, openUntil: 0 };
    state.stats.set(k, s);
  }
  return s;
}

/** Where each paid call is counted (the console's API usage page). */
type UsageSink = (e: { provider: string; capability: Capability; ok: boolean; error?: string }) => void;
let usageSink: UsageSink | undefined;
export function setUsageSink(fn: UsageSink | undefined): void {
  usageSink = fn;
}
function counted(cap: Capability, id: string, ok: boolean, error?: string): void {
  const info = state.providers.get(keyOf(cap, id));
  // Local fallbacks with no key (browser, rules, saved copies) cost nothing.
  if (!usageSink || !info || info.keys.length === 0) return;
  try {
    usageSink({ provider: id, capability: cap, ok, ...(error ? { error } : {}) });
  } catch {
    // Counting never breaks a call.
  }
}

export function registerProvider(info: ProviderInfo): void {
  state.providers.set(keyOf(info.capability, info.id), info);
}

export function isOpen(cap: Capability, id: string, now = Date.now()): boolean {
  return stats(cap, id).openUntil > now;
}

/** Is this provider's key set? */
export function isConfigured(cap: Capability, id: string): boolean {
  return Boolean(state.providers.get(keyOf(cap, id))?.configured());
}

/**
 * The provider answered, but this one recipient can't be reached: the person
 * blocked the bot, the number isn't on WhatsApp, they replied STOP. Not the
 * provider's fault, so it never counts toward the breaker (one blocked chat
 * must not stop reminders for everyone), and trying again won't help.
 */
export class RecipientError extends Error {
  constructor(message: string, opts: { cause?: unknown } = {}) {
    super(message, opts);
    this.name = "RecipientError";
  }
}

export function isRecipientError(err: unknown): err is RecipientError {
  return err instanceof RecipientError;
}

export function recordSuccess(cap: Capability, id: string, ms: number): void {
  const s = stats(cap, id);
  s.calls += 1;
  s.consecutiveFailures = 0;
  s.openUntil = 0;
  s.lastLatencyMs = ms;
  s.lastSuccessAt = new Date().toISOString();
  counted(cap, id, true);
}

export function recordFailure(cap: Capability, id: string, err: unknown, ms?: number): void {
  const s = stats(cap, id);
  s.calls += 1;
  s.failures += 1;
  s.consecutiveFailures += 1;
  s.lastError = redact(err instanceof Error ? err.message : String(err)).slice(0, 300);
  s.lastErrorAt = new Date().toISOString();
  if (ms !== undefined) s.lastLatencyMs = ms;
  counted(cap, id, false, s.lastError);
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
    if (!info || !info.configured() || isOpen(cap, id) || isSwitchedOff(cap, id)) continue;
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
      noteFallback(cap, order, id);
      return { value, provider: id, ms, tried };
    } catch (err) {
      const ms = Date.now() - started;
      if (isRecipientError(err)) {
        // The provider is up (it answered); the next rung can't reach this person either.
        recordSuccess(cap, id, ms);
        throw err;
      }
      recordFailure(cap, id, err, ms);
      log.warn("provider failed, trying next", { component: "registry", capability: cap, provider: id, ms, err });
    }
  }
  noteFallback(cap, order, null);
  return null;
}

export type HedgeOptions = { hedgeMs: number; deadlineMs: number };

/**
 * Walk a ladder without waiting for slow rungs. The next rung starts when the
 * current one fails, has nothing, or is still silent after hedgeMs. When no
 * other rung is left, the first one is asked once more if it is still silent
 * (a stuck request often succeeds when sent again). Losers are aborted.
 *
 * If every configured rung has an open breaker, the first is tried anyway:
 * one bounded attempt is better than certain silence.
 */
export async function runHedged<T>(
  cap: Capability,
  order: string[],
  attempt: (providerId: string, signal: AbortSignal) => Promise<T | null>,
  { hedgeMs, deadlineMs }: HedgeOptions,
): Promise<LadderResult<T> | null> {
  const configured = order.filter((id) => state.providers.get(keyOf(cap, id))?.configured() && !isSwitchedOff(cap, id));
  const closed = configured.filter((id) => !isOpen(cap, id));
  const rungs = closed.length ? closed : configured.slice(0, 1);
  if (!rungs.length) return null;
  const plan = [...rungs, rungs[0]];

  const started = Date.now();
  const tried: string[] = [];
  const settled = new Set<string>();
  type Run = { id: string; at: number; abort: AbortController };
  const pending = new Set<Run>();

  return new Promise((resolve) => {
    let next = 0;
    let done = false;
    let hedge: ReturnType<typeof setTimeout> | undefined;

    const finish = (result: LadderResult<T> | null, why: string) => {
      if (done) return;
      done = true;
      clearTimeout(hedge);
      clearTimeout(deadline);
      // A provider that was overtaken or ran out of time counts as a failure, so
      // the breaker soon skips it. Not when its own second request won.
      const slow = new Set([...pending].map((r) => r.id).filter((id) => id !== result?.provider && !settled.has(id)));
      for (const id of slow) {
        const first = [...pending].find((r) => r.id === id)!;
        const ms = Date.now() - first.at;
        if (ms >= hedgeMs) {
          recordFailure(cap, id, new Error(`${why} after ${ms} ms`), ms);
          log.warn("provider too slow", { component: "registry", capability: cap, provider: id, ms, why });
        }
      }
      for (const r of pending) r.abort.abort();
      noteFallback(cap, order, result?.provider ?? null);
      resolve(result);
    };

    const launch = () => {
      clearTimeout(hedge);
      if (done) return;
      const id = plan[next];
      // The repeat only makes sense while the first request is still silent.
      if (id === undefined || (next === plan.length - 1 && settled.has(id))) {
        if (!pending.size) finish(null, "no answer");
        return;
      }
      next += 1;
      if (!tried.includes(id)) tried.push(id);
      const run: Run = { id, at: Date.now(), abort: new AbortController() };
      pending.add(run);
      hedge = setTimeout(launch, hedgeMs);
      Promise.resolve()
        .then(() => attempt(id, run.abort.signal))
        .then(
          (value) => {
            if (done) return;
            pending.delete(run);
            settled.add(id);
            recordSuccess(cap, id, Date.now() - run.at);
            if (value === null || value === undefined) launch();
            else finish({ value, provider: id, ms: Date.now() - started, tried }, "overtaken");
          },
          (err) => {
            if (done) return;
            pending.delete(run);
            settled.add(id);
            const ms = Date.now() - run.at;
            recordFailure(cap, id, err, ms);
            log.warn("provider failed, trying next", { component: "registry", capability: cap, provider: id, ms, err });
            launch();
          },
        );
    };

    const deadline = setTimeout(() => finish(null, "timed out"), deadlineMs);
    launch();
  });
}

export type ProviderStatus = {
  id: string;
  label: string;
  capability: Capability;
  configured: boolean;
  free: boolean;
  state: "ready" | "key_not_set" | "circuit_open" | "degraded" | "switched_off";
  /** The operator may switch it off in the console (paid rungs only). */
  switchable: boolean;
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
      state: !configured ? "key_not_set" : isSwitchedOff(info.capability, info.id) ? "switched_off" : open ? "circuit_open" : s.consecutiveFailures > 0 ? "degraded" : "ready",
      switchable: canSwitchOff(info.capability, info.id),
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
  off.clear();
}
