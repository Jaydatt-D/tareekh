// The conversation log: one row per turn, with which provider handled each
// step and how long each step took. Powers the console's Conversations page
// and the latency numbers on the Overview.

import crypto from "node:crypto";
import { json, nowIso, num, store } from "@/platform/db";
import type { Channel, Lang } from "@/core/domain/types";

export type TurnTimings = Partial<Record<"stt" | "understand" | "lookup" | "compose" | "tts" | "total", number>>;
export type TurnProviders = Partial<Record<"stt" | "understand" | "compose" | "tts" | "cases", string>>;

export type TurnLog = {
  id: number;
  sessionId: string;
  channel: Channel;
  inputKind: "text" | "audio" | "image" | "action";
  transcript?: string;
  lang: Lang;
  intent?: string;
  understoodBy?: string;
  replyKind: string;
  replyText: string;
  cnr?: string;
  groundedBy?: string;
  providers: TurnProviders;
  timings: TurnTimings;
  requestId?: string;
  createdAt: string;
};

type Row = {
  id: number | string;
  session_id: string;
  channel: Channel;
  input_kind: TurnLog["inputKind"];
  transcript: string | null;
  lang: Lang;
  intent: string | null;
  understood_by: string | null;
  reply_kind: string;
  reply_text: string;
  cnr: string | null;
  grounded_by: string | null;
  providers_json: string;
  timings_json: string;
  request_id: string | null;
  created_at: string;
};

function toLog(r: Row): TurnLog {
  return {
    id: num(r.id),
    sessionId: r.session_id,
    channel: r.channel,
    inputKind: r.input_kind,
    transcript: r.transcript ?? undefined,
    lang: r.lang,
    intent: r.intent ?? undefined,
    understoodBy: r.understood_by ?? undefined,
    replyKind: r.reply_kind,
    replyText: r.reply_text,
    cnr: r.cnr ?? undefined,
    groundedBy: r.grounded_by ?? undefined,
    providers: json(r.providers_json, {}),
    timings: json(r.timings_json, {}),
    requestId: r.request_id ?? undefined,
    createdAt: r.created_at,
  };
}

function percentile(values: number[], p: number): number | undefined {
  if (!values.length) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

/** The log keeps a short hash of the conversation id, not the id itself. */
export const sessionHash = (id: string) => crypto.createHash("sha1").update(id).digest("hex").slice(0, 10);

export const turns = {
  /** One turn by its request id, only if it belongs to one of these conversations. */
  async byRequest(requestId: string, sessionIds: string[]): Promise<TurnLog | undefined> {
    if (!sessionIds.length) return undefined;
    const hashes = sessionIds.map(sessionHash);
    const row = await (await store()).get<Row>(
      `SELECT * FROM turns WHERE request_id = ? AND session_id IN (${hashes.map(() => "?").join(", ")}) ORDER BY id DESC LIMIT 1`,
      requestId,
      ...hashes,
    );
    return row ? toLog(row) : undefined;
  },

  /** The latest turns of these conversations, oldest first. */
  async forSessions(sessionIds: string[], limit: number): Promise<TurnLog[]> {
    if (!sessionIds.length) return [];
    const hashes = sessionIds.map(sessionHash);
    const rows = await (await store()).all<Row>(
      `SELECT * FROM turns WHERE session_id IN (${hashes.map(() => "?").join(", ")}) ORDER BY id DESC LIMIT ?`,
      ...hashes,
      limit,
    );
    return rows.map(toLog).reverse();
  },

  /** The conversation's own turns, and each linked session's turns since it was linked. */
  async forConversation(conversationId: string, linked: { sessionId: string; linkedAt: string }[], limit: number): Promise<TurnLog[]> {
    const where = ["session_id = ?", ...linked.map(() => "(session_id = ? AND created_at >= ?)")].join(" OR ");
    const args = [sessionHash(conversationId), ...linked.flatMap((l) => [sessionHash(l.sessionId), l.linkedAt])];
    const rows = await (await store()).all<Row>(`SELECT * FROM turns WHERE ${where} ORDER BY id DESC LIMIT ?`, ...args, limit);
    return rows.map(toLog).reverse();
  },

  async add(t: Omit<TurnLog, "id" | "createdAt">): Promise<void> {
    await (await store()).run(
        `INSERT INTO turns (session_id, channel, input_kind, transcript, lang, intent, understood_by, reply_kind, reply_text, cnr,
           grounded_by, providers_json, timings_json, request_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        t.sessionId,
        t.channel,
        t.inputKind,
        t.transcript ?? null,
        t.lang,
        t.intent ?? null,
        t.understoodBy ?? null,
        t.replyKind,
        t.replyText,
        t.cnr ?? null,
        t.groundedBy ?? null,
        JSON.stringify(t.providers),
        JSON.stringify(t.timings),
        t.requestId ?? null,
        nowIso(),
      );
  },

  async list(opts: { sessionId?: string; limit?: number } = {}): Promise<TurnLog[]> {
    const rows = await (await store()).all<Row>(
      `SELECT * FROM turns ${opts.sessionId ? "WHERE session_id = ?" : ""} ORDER BY id DESC LIMIT ?`,
      ...(opts.sessionId ? [opts.sessionId, opts.limit ?? 200] : [opts.limit ?? 200]),
    );
    return rows.map(toLog);
  },

  /** Turns logged at or after this time, newest first (for the console's ranges and charts). */
  async since(iso: string, limit = 5000): Promise<TurnLog[]> {
    const rows = await (await store()).all<Row>("SELECT * FROM turns WHERE created_at >= ? ORDER BY id DESC LIMIT ?", iso, limit);
    return rows.map(toLog);
  },

  /** Latency and usage numbers over the last N turns. */
  async stats(window = 500) {
    const db = await store();
    const rows = await db.all<Row>("SELECT * FROM turns ORDER BY id DESC LIMIT ?", window);
    const logs = rows.map(toLog);
    const totals = logs.map((l) => l.timings.total).filter((n): n is number => typeof n === "number");
    const byLang: Record<string, number> = {};
    const byChannel: Record<string, number> = {};
    const byKind: Record<string, number> = {};
    let llm = 0;
    for (const l of logs) {
      byLang[l.lang] = (byLang[l.lang] ?? 0) + 1;
      byChannel[l.channel] = (byChannel[l.channel] ?? 0) + 1;
      byKind[l.replyKind] = (byKind[l.replyKind] ?? 0) + 1;
      if (l.understoodBy === "llm" || l.understoodBy === "merged") llm += 1;
    }
    const sessionsCount = num((await db.get<{ n: unknown }>("SELECT COUNT(DISTINCT session_id) AS n FROM turns"))?.n);
    const allTurns = num((await db.get<{ n: unknown }>("SELECT COUNT(*) AS n FROM turns"))?.n);
    return {
      turns: allTurns,
      sessions: sessionsCount,
      p50: percentile(totals, 50),
      p95: percentile(totals, 95),
      byLang,
      byChannel,
      byKind,
      llmShare: logs.length ? llm / logs.length : 0,
      answered: byKind.answer ?? 0,
      adviceDeflected: (byKind.advice ?? 0) + (byKind.legal_help ?? 0),
    };
  },
};
