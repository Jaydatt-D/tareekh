// SQLite through Node's built-in driver (node:sqlite): real SQL, transactions
// and migrations with zero native dependencies, so `docker compose up` works
// everywhere. Repositories in ./repositories are the only callers; moving to
// Postgres later means rewriting those files, nothing else.

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "@/platform/config";
import { log } from "@/platform/logger";

const MIGRATIONS: { version: number; name: string; sql: string }[] = [
  {
    version: 1,
    name: "initial schema",
    sql: `
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY,
        channel TEXT NOT NULL,
        state_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE cases (
        cnr TEXT PRIMARY KEY,
        record_json TEXT NOT NULL,
        source_kind TEXT NOT NULL,
        provider TEXT NOT NULL,
        observed_at TEXT NOT NULL,
        next_date TEXT,
        stage TEXT,
        disposed INTEGER NOT NULL DEFAULT 0,
        tracked INTEGER NOT NULL DEFAULT 0,
        first_seen_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX cases_next_date ON cases(next_date);

      CREATE TABLE case_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cnr TEXT NOT NULL,
        hash TEXT NOT NULL,
        record_json TEXT NOT NULL,
        observed_at TEXT NOT NULL
      );
      CREATE INDEX case_snapshots_cnr ON case_snapshots(cnr, id);

      CREATE TABLE case_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cnr TEXT NOT NULL,
        type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        detected_at TEXT NOT NULL
      );
      CREATE INDEX case_events_cnr ON case_events(cnr, id);

      CREATE TABLE subscriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cnr TEXT NOT NULL,
        contact TEXT NOT NULL,
        channel TEXT NOT NULL,
        lang TEXT NOT NULL,
        consent_at TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        UNIQUE (cnr, contact)
      );

      CREATE TABLE outbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        cnr TEXT NOT NULL,
        contact TEXT NOT NULL,
        channel TEXT NOT NULL,
        lang TEXT NOT NULL,
        text TEXT NOT NULL,
        dedupe_key TEXT UNIQUE,
        status TEXT NOT NULL,
        scheduled_for TEXT NOT NULL,
        sent_at TEXT,
        attempts INTEGER NOT NULL DEFAULT 0,
        provider TEXT,
        error TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX outbox_due ON outbox(status, scheduled_for);

      CREATE TABLE turns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        channel TEXT NOT NULL,
        input_kind TEXT NOT NULL,
        transcript TEXT,
        lang TEXT NOT NULL,
        intent TEXT,
        understood_by TEXT,
        reply_kind TEXT NOT NULL,
        reply_text TEXT NOT NULL,
        cnr TEXT,
        grounded_by TEXT,
        providers_json TEXT NOT NULL,
        timings_json TEXT NOT NULL,
        request_id TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX turns_session ON turns(session_id, id);
      CREATE INDEX turns_created ON turns(created_at);

      CREATE TABLE assist_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT,
        kind TEXT NOT NULL,
        lang TEXT NOT NULL,
        contact TEXT,
        details_json TEXT NOT NULL,
        status TEXT NOT NULL,
        resolved_cnr TEXT,
        note TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    name: "reminders for family members",
    sql: `ALTER TABLE subscriptions ADD COLUMN relation TEXT NOT NULL DEFAULT 'self';`,
  },
];

type DbState = { db: DatabaseSync; file: string };
const g = globalThis as unknown as { __tareekhDb?: DbState };

function migrate(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)`);
  const applied = new Set(
    (db.prepare("SELECT version FROM schema_migrations").all() as { version: number }[]).map((r) => r.version),
  );
  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;
    db.exec("BEGIN");
    try {
      db.exec(m.sql);
      db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)").run(
        m.version,
        m.name,
        new Date().toISOString(),
      );
      db.exec("COMMIT");
      log.info("database migration applied", { component: "db", version: m.version, name: m.name });
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
}

function open(file: string): DatabaseSync {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  migrate(db);
  return db;
}

/** The process-wide connection, opened (and migrated) on first use. */
export function getDb(): DatabaseSync {
  if (g.__tareekhDb) return g.__tareekhDb.db;
  const file = path.resolve(config.dataDir, "tareekh.db");
  const db = open(file);
  g.__tareekhDb = { db, file };
  log.info("database ready", { component: "db", file });
  return db;
}

/** Tests: use a fresh in-memory database. */
export function useMemoryDbForTests(): DatabaseSync {
  const db = open(":memory:");
  g.__tareekhDb = { db, file: ":memory:" };
  return db;
}

/** Run several statements atomically. */
export function tx<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = fn(db);
    db.exec("COMMIT");
    return out;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function json<T>(text: unknown, fallback: T): T {
  if (typeof text !== "string") return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
