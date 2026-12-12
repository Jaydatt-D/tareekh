// Structured logging.
//
// - JSON lines in production (one object per line, easy to ship anywhere),
//   readable single lines in development.
// - Every entry carries the request id and a hashed session id from the
//   current request context (AsyncLocalStorage), so one turn can be followed
//   across STT, understanding, case lookup and TTS.
// - Phone numbers, API keys and bearer tokens are redacted before writing.
// - The last 500 entries are kept in memory for the console's Logs page.

import { AsyncLocalStorage } from "node:async_hooks";
import { config } from "@/platform/config";

export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogEntry = {
  ts: string;
  level: LogLevel;
  msg: string;
  component?: string;
  requestId?: string;
  sessionId?: string;
  [key: string]: unknown;
};

/** A rung that answered after the ones before it didn't (or nothing answered: provider null). */
export type Fallback = { capability: string; provider: string | null; passed: string[] };
type RequestContext = { requestId: string; sessionId?: string; fallbacks?: Fallback[] };

const store = new AsyncLocalStorage<RequestContext>();
const RANK: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const RING_SIZE = 500;

type GlobalLogState = { ring: LogEntry[] };
const g = globalThis as unknown as { __tareekhLogs?: GlobalLogState };
const state: GlobalLogState = (g.__tareekhLogs ??= { ring: [] });

export function runWithContext<T>(ctx: RequestContext, fn: () => T): T {
  return store.run(ctx, fn);
}

export function currentContext(): RequestContext | undefined {
  return store.getStore();
}

export function setSessionInContext(sessionId: string): void {
  const ctx = store.getStore();
  if (ctx) ctx.sessionId = sessionId;
}

// Indian mobile numbers, not preceded by a letter or digit (so CNR digits are left alone).
const PHONE = /(?<![A-Za-z\d])(\+?91[\s-]?)?[6-9]\d{2}[\s-]?\d{3}[\s-]?\d{4}\b/g;
const SECRETS: RegExp[] = [
  /sk-ant-[A-Za-z0-9_-]{8,}/g,
  /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /(api[-_]?key|xi-api-key|api-subscription-key|auth[-_]?token)(["'\s:=]+)[A-Za-z0-9._-]{6,}/gi,
];

/** Mask phone numbers and secrets inside any string. */
export function redact(text: string): string {
  let out = text.replace(PHONE, (m) => `+91XXXXXX${m.replace(/\D/g, "").slice(-4)}`);
  for (const re of SECRETS) out = out.replace(re, (m) => (m.toLowerCase().startsWith("bearer") ? "Bearer [redacted]" : "[redacted]"));
  return out;
}

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[depth]";
  if (typeof value === "string") return redact(value);
  if (value instanceof Error) return { name: value.name, message: redact(value.message), code: (value as { code?: string }).code };
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redactValue(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = /phone|contact|token|secret|password|apikey|api_key/i.test(k) && typeof v === "string" ? maskContact(v) : redactValue(v, depth + 1);
    }
    return out;
  }
  return value;
}

/** "+919876543210" → "+91XXXXXX3210". */
export function maskContact(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 6) return "[redacted]";
  return `+${digits.slice(0, digits.length - 10) || "91"}XXXXXX${digits.slice(-4)}`;
}

function write(entry: LogEntry): void {
  state.ring.push(entry);
  if (state.ring.length > RING_SIZE) state.ring.splice(0, state.ring.length - RING_SIZE);
  const stream = entry.level === "error" || entry.level === "warn" ? process.stderr : process.stdout;
  if (config.logFormat === "json") {
    stream.write(`${JSON.stringify(entry)}\n`);
    return;
  }
  const { ts, level, msg, component, requestId, sessionId, ...rest } = entry;
  const extra = Object.keys(rest).length ? ` ${JSON.stringify(rest)}` : "";
  const tag = component ? `[${component}] ` : "";
  const rid = requestId ? ` rid=${requestId.slice(0, 8)}` : "";
  stream.write(`${ts.slice(11, 23)} ${level.toUpperCase().padEnd(5)} ${tag}${msg}${rid}${sessionId ? ` sid=${sessionId}` : ""}${extra}\n`);
}

export type Logger = {
  debug: (msg: string, fields?: Record<string, unknown>) => void;
  info: (msg: string, fields?: Record<string, unknown>) => void;
  warn: (msg: string, fields?: Record<string, unknown>) => void;
  error: (msg: string, fields?: Record<string, unknown>) => void;
  child: (component: string) => Logger;
};

function make(component?: string): Logger {
  const emit = (level: LogLevel, msg: string, fields?: Record<string, unknown>) => {
    if (RANK[level] < RANK[config.logLevel]) return;
    const ctx = store.getStore();
    const entry: LogEntry = {
      ts: new Date().toISOString(),
      level,
      msg: redact(msg),
      ...(component ? { component } : {}),
      ...(ctx?.requestId ? { requestId: ctx.requestId } : {}),
      ...(ctx?.sessionId ? { sessionId: ctx.sessionId } : {}),
      ...((fields ? redactValue(fields) : {}) as Record<string, unknown>),
    };
    try {
      write(entry);
    } catch {
      // Logging must never break a request.
    }
  };
  return {
    debug: (m, f) => emit("debug", m, f),
    info: (m, f) => emit("info", m, f),
    warn: (m, f) => emit("warn", m, f),
    error: (m, f) => emit("error", m, f),
    child: (c) => make(component ? `${component}.${c}` : c),
  };
}

export const log = make();

/** Most recent entries, newest first, for the console. */
export function recentLogs(opts: { limit?: number; level?: LogLevel; component?: string } = {}): LogEntry[] {
  const min = RANK[opts.level ?? "debug"];
  return state.ring
    .filter((e) => RANK[e.level] >= min && (!opts.component || e.component?.startsWith(opts.component)))
    .slice(-(opts.limit ?? 200))
    .reverse();
}
