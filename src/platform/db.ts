// Storage: one small async interface, two drivers.
//
//   SQLite   (default) Node's built-in node:sqlite. Zero setup, so
//            `docker compose up` works with no .env. One server.
//   Postgres DATABASE_URL=postgres://… . Several web servers and workers
//            can share it: due reminders are claimed with FOR UPDATE SKIP
//            LOCKED, Case Watch runs under a lease (see repositories/leases),
//            and migrations take an advisory lock.
//
// Repositories in ./repositories are the only callers. SQL is written once
// with `?` placeholders; the Postgres driver numbers them ($1, $2…) and the
// migration DDL is translated (AUTOINCREMENT → BIGSERIAL, BLOB → BYTEA).
//
// SQLite is a single connection, so a transaction holds a lock that other
// statements wait for; code inside tx() must use the store it is given.

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "@/platform/config";
import { log } from "@/platform/logger";
import { isSupabaseHost, pgConnectOptions } from "@/platform/db-ssl";

export type Param = string | number | null | Uint8Array;
export type Row = Record<string, unknown>;

export interface Store {
  readonly kind: "sqlite" | "postgres";
  all<T = Row>(sql: string, ...params: Param[]): Promise<T[]>;
  get<T = Row>(sql: string, ...params: Param[]): Promise<T | undefined>;
  /** Run a statement; resolves to the number of rows changed. */
  run(sql: string, ...params: Param[]): Promise<number>;
  /** Several statements, no parameters (migrations). */
  exec(sql: string): Promise<void>;
  tx<T>(fn: (s: Store) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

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
  {
    version: 3,
    name: "shared audio and worker leases",
    sql: `
      CREATE TABLE audio_cache (
        id TEXT PRIMARY KEY,
        mime TEXT NOT NULL,
        data BLOB NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE leases (
        name TEXT PRIMARY KEY,
        holder TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 4,
    name: "saved photo readings",
    sql: `
      CREATE TABLE photo_readings (
        hash TEXT PRIMARY KEY,
        reading_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 5,
    name: "voice clips expire",
    // NULL: a fixed phrase, kept and reused. Otherwise deleted after this time.
    // Clips made before this cannot be told apart, so they expire now and any
    // fixed phrase among them is made again once, on next use.
    sql: `
      ALTER TABLE audio_cache ADD COLUMN expires_at TEXT;
      UPDATE audio_cache SET expires_at = created_at;
    `,
  },
  {
    version: 6,
    name: "one Tareekh across web and Telegram",
    // A person is known by their conversation id: the session id of their
    // first channel. A linked browser points at the Telegram conversation.
    // The case file and the usage counts outlive the conversation cleanup.
    sql: `
      CREATE TABLE people (
        id TEXT PRIMARY KEY,
        prefers_voice INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE session_links (
        session_id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        channel TEXT NOT NULL,
        linked_at TEXT NOT NULL
      );
      CREATE INDEX session_links_conv ON session_links (conversation_id);

      CREATE TABLE link_codes (
        code_hash TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        cnr TEXT,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE case_file (
        owner_id TEXT NOT NULL,
        cnr TEXT NOT NULL,
        title TEXT NOT NULL,
        court TEXT,
        next_date TEXT,
        last_explanation TEXT,
        looked_up_at TEXT NOT NULL,
        PRIMARY KEY (owner_id, cnr)
      );

      CREATE TABLE usage_daily (
        day TEXT NOT NULL,
        provider TEXT NOT NULL,
        capability TEXT NOT NULL,
        calls INTEGER NOT NULL DEFAULT 0,
        failures INTEGER NOT NULL DEFAULT 0,
        units INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        last_error_at TEXT,
        PRIMARY KEY (day, provider, capability)
      );
    `,
  },
  {
    version: 7,
    name: "cases kept from a paper or a description",
    // court: found in the court records; paper: read from a photo; said: as
    // the person described it. The last two aren't checked with the court.
    sql: `ALTER TABLE case_file ADD COLUMN source TEXT NOT NULL DEFAULT 'court';`,
  },
  {
    version: 8,
    name: "the Telegram name a browser is asked to link to",
    // A chat that said yes to a browser's code waits for the browser's yes;
    // the browser is shown this name so it can tell whose chat it is, and
    // the chat is answered in its own language.
    sql: `
      ALTER TABLE link_codes ADD COLUMN label TEXT;
      ALTER TABLE link_codes ADD COLUMN lang TEXT;
    `,
  },
  {
    version: 9,
    name: "the case diary: what a person tells us about their own case",
    // Kept apart from the court record and never mixed into it: the case
    // card lays these over the record, marked "you told us", and the court
    // record wins where both speak. Removed with the case from the case file.
    sql: `
      CREATE TABLE IF NOT EXISTS case_diary (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id TEXT NOT NULL,
        cnr TEXT NOT NULL,
        happened_on TEXT NOT NULL,
        stage TEXT,
        next_date TEXT,
        next_stage TEXT,
        note TEXT,
        by_kind TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS case_diary_owner ON case_diary (owner_id, cnr, happened_on);
    `,
  },
  {
    version: 10,
    name: "when a message was claimed for sending",
    // A worker killed mid-send leaves its rows in 'sending'; cleanup puts
    // the ones claimed long ago back in the queue.
    sql: `ALTER TABLE outbox ADD COLUMN claimed_at TEXT;`,
  },
  {
    version: 11,
    name: "the person's own case: outcomes, no next date, their own cases, whose reminder",
    // Additive only. A person's update can now close a case (outcome) or say
    // no date was given (no_next). my_cases holds a case a person added from
    // a paper or typed in, private to them, when the court records we reach
    // don't have it. A reminder knows whose it is (owner_id), so it follows
    // the date that person told us.
    sql: `
      ALTER TABLE case_diary ADD COLUMN outcome TEXT;
      ALTER TABLE case_diary ADD COLUMN no_next INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE subscriptions ADD COLUMN owner_id TEXT;
      CREATE TABLE IF NOT EXISTS my_cases (
        owner_id TEXT NOT NULL,
        cnr TEXT NOT NULL,
        record TEXT NOT NULL,
        source TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (owner_id, cnr)
      );
    `,
  },
  {
    version: 12,
    name: "lawyers: accounts, clients by consent, updates the client accepts",
    // A lawyer sees a case only after its owner gives them a code from the
    // case page (consent). A lawyer's update waits in case_update_requests
    // until the owner accepts; only then is it written to the case diary,
    // marked "from your lawyer". Messages from a lawyer stay in the app.
    sql: `
      CREATE TABLE IF NOT EXISTS lawyers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        enrolment TEXT NOT NULL,
        phone TEXT,
        password_hash TEXT,
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS lawyers_enrolment ON lawyers (enrolment);

      CREATE TABLE IF NOT EXISTS lawyer_sessions (
        token_hash TEXT PRIMARY KEY,
        lawyer_id TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS lawyer_invites (
        code_hash TEXT PRIMARY KEY,
        lawyer_id TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS lawyer_share_codes (
        code_hash TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        cnr TEXT NOT NULL,
        client_name TEXT,
        lang TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS lawyer_clients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lawyer_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        cnr TEXT NOT NULL,
        client_name TEXT NOT NULL,
        lang TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS lawyer_clients_lawyer ON lawyer_clients (lawyer_id, status);
      CREATE INDEX IF NOT EXISTS lawyer_clients_owner ON lawyer_clients (owner_id, cnr);

      CREATE TABLE IF NOT EXISTS case_update_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        link_id INTEGER NOT NULL,
        lawyer_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        cnr TEXT NOT NULL,
        happened_on TEXT NOT NULL,
        stage TEXT,
        next_date TEXT,
        next_stage TEXT,
        note TEXT,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        decided_at TEXT
      );
      CREATE INDEX IF NOT EXISTS case_update_requests_owner ON case_update_requests (owner_id, cnr, status);
      CREATE INDEX IF NOT EXISTS case_update_requests_lawyer ON case_update_requests (lawyer_id, status);

      CREATE TABLE IF NOT EXISTS lawyer_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        link_id INTEGER NOT NULL,
        lawyer_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        cnr TEXT NOT NULL,
        kind TEXT NOT NULL,
        text TEXT NOT NULL,
        send_on TEXT NOT NULL,
        seen_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS lawyer_messages_owner ON lawyer_messages (owner_id, cnr);
      CREATE INDEX IF NOT EXISTS lawyer_messages_lawyer ON lawyer_messages (lawyer_id, created_at);

      ALTER TABLE assist_requests ADD COLUMN claimed_by TEXT;
    `,
  },
  {
    version: 13,
    name: "providers the operator switched off",
    // A paid rung switched off in the console (System page), so a fallback
    // can be shown live. Every server reads it, so it is in the database.
    sql: `
      CREATE TABLE IF NOT EXISTS provider_switches (
        capability TEXT NOT NULL,
        provider TEXT NOT NULL,
        off_at TEXT NOT NULL,
        PRIMARY KEY (capability, provider)
      );
    `,
  },
  {
    version: 14,
    name: "user accounts",
    // A person signs in with an ID they pick and their name. Their data is
    // kept under "u:<id>". Sessions are random tokens; only their hash is kept.
    // A Telegram chat linked to an account: one chat per account.
    sql: `
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS user_sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS user_sessions_user ON user_sessions (user_id);
      CREATE TABLE IF NOT EXISTS user_telegram (
        user_id TEXT PRIMARY KEY,
        chat_id TEXT NOT NULL,
        linked_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS user_telegram_chat ON user_telegram (chat_id);
    `,
  },
  {
    version: 15,
    name: "what happened, in the person's own words",
    // One note per person and case, shown on their case page. Additive only.
    sql: `
      CREATE TABLE IF NOT EXISTS case_stories (
        owner_id TEXT NOT NULL,
        cnr TEXT NOT NULL,
        text TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (owner_id, cnr)
      );
    `,
  },
];

/** SQLite DDL → Postgres DDL. The rest of the schema is portable as written. */
export function toPostgresDdl(sql: string): string {
  return sql.replace(/INTEGER PRIMARY KEY AUTOINCREMENT/g, "BIGSERIAL PRIMARY KEY").replace(/\bBLOB\b/g, "BYTEA");
}

/** `?` → `$1, $2…`, skipping quoted strings. */
export function numberPlaceholders(sql: string): string {
  let n = 0;
  let out = "";
  let quoted = false;
  for (const ch of sql) {
    if (ch === "'") quoted = !quoted;
    out += ch === "?" && !quoted ? `$${++n}` : ch;
  }
  return out;
}

/** One-at-a-time lock, for drivers with a single connection. */
class Mutex {
  private tail: Promise<unknown> = Promise.resolve();
  run<T>(fn: () => Promise<T> | T): Promise<T> {
    const next = this.tail.then(fn, fn);
    this.tail = next.catch(() => undefined);
    return next;
  }
}

// ---------------------------------------------------------------------------
// SQLite

class SqliteStore implements Store {
  readonly kind = "sqlite" as const;
  constructor(
    private readonly db: DatabaseSync,
    private readonly lock: Mutex | null = new Mutex(),
  ) {}

  private use<T>(fn: () => T): Promise<T> {
    return this.lock ? this.lock.run(fn) : Promise.resolve().then(fn);
  }
  all<T = Row>(sql: string, ...params: Param[]): Promise<T[]> {
    return this.use(() => this.db.prepare(sql).all(...params) as T[]);
  }
  get<T = Row>(sql: string, ...params: Param[]): Promise<T | undefined> {
    return this.use(() => this.db.prepare(sql).get(...params) as T | undefined);
  }
  run(sql: string, ...params: Param[]): Promise<number> {
    return this.use(() => Number(this.db.prepare(sql).run(...params).changes));
  }
  exec(sql: string): Promise<void> {
    return this.use(() => void this.db.exec(sql));
  }
  tx<T>(fn: (s: Store) => Promise<T>): Promise<T> {
    // Inside a transaction, statements run directly (the lock is already held).
    if (!this.lock) return fn(this);
    return this.lock.run(async () => {
      this.db.exec("BEGIN IMMEDIATE");
      try {
        const out = await fn(new SqliteStore(this.db, null));
        this.db.exec("COMMIT");
        return out;
      } catch (err) {
        this.db.exec("ROLLBACK");
        throw err;
      }
    });
  }
  async close(): Promise<void> {
    this.db.close();
  }
}

export function openSqlite(file: string, opts: { readOnly?: boolean } = {}): SqliteStore {
  if (opts.readOnly) {
    // For reading another copy (npm run db:copy): never changes the file.
    const db = new DatabaseSync(file, { readOnly: true });
    db.exec("PRAGMA busy_timeout = 3000;");
    return new SqliteStore(db);
  }
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  return new SqliteStore(db);
}

// ---------------------------------------------------------------------------
// Postgres (node-postgres Pool in production; PGlite in tests)

type PgResult = { rows: Row[]; rowCount?: number | null; affectedRows?: number };
export type PgQueryable = { query(text: string, params?: unknown[]): Promise<PgResult>; exec?(sql: string): Promise<unknown> };
/** How to open a transaction: a pooled client (pg) or the one connection, locked (PGlite). */
export type PgTxOpener = () => Promise<{ q: PgQueryable; finish(ok: boolean): Promise<void> }>;

export class PostgresStore implements Store {
  readonly kind = "postgres" as const;
  constructor(
    private readonly q: PgQueryable,
    private readonly openTx: PgTxOpener | null,
    private readonly onClose: () => Promise<void> = async () => undefined,
  ) {}

  private async query(sql: string, params: Param[]): Promise<PgResult> {
    return this.q.query(numberPlaceholders(sql), params);
  }
  async all<T = Row>(sql: string, ...params: Param[]): Promise<T[]> {
    return (await this.query(sql, params)).rows as T[];
  }
  async get<T = Row>(sql: string, ...params: Param[]): Promise<T | undefined> {
    return (await this.query(sql, params)).rows[0] as T | undefined;
  }
  async run(sql: string, ...params: Param[]): Promise<number> {
    const r = await this.query(sql, params);
    return Number(r.rowCount ?? r.affectedRows ?? 0);
  }
  async exec(sql: string): Promise<void> {
    if (this.q.exec) await this.q.exec(sql);
    else await this.q.query(sql);
  }
  async tx<T>(fn: (s: Store) => Promise<T>): Promise<T> {
    if (!this.openTx) return fn(this);
    const { q, finish } = await this.openTx();
    let out: T;
    try {
      out = await fn(new PostgresStore(q, null));
    } catch (err) {
      // The caller's error is the one that matters, not a failed ROLLBACK.
      await finish(false).catch((rollbackErr) => log.warn("rollback failed", { component: "db", err: rollbackErr }));
      throw err;
    }
    // Outside the try: a failed COMMIT must not be followed by a ROLLBACK on
    // a connection that has already gone back to the pool.
    await finish(true);
    return out;
  }
  close(): Promise<void> {
    return this.onClose();
  }
}

async function openPostgres(url: string): Promise<PostgresStore> {
  const { Pool } = await import("pg");
  // A full pool or an unreachable database fails a request after 10 s
  // instead of making it wait forever.
  const pool = new Pool({ ...pgConnectOptions(url, config.db.caCert), max: config.db.poolSize, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000, allowExitOnIdle: true });
  pool.on("error", (err) => log.error("postgres pool error", { component: "db", err }));
  return new PostgresStore(
    pool,
    async () => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
      } catch (err) {
        // A connection that can't even BEGIN is broken: drop it, don't pool it.
        client.release(err instanceof Error ? err : true);
        throw err;
      }
      let released = false;
      return {
        q: client,
        async finish(ok) {
          if (released) return;
          released = true;
          try {
            await client.query(ok ? "COMMIT" : "ROLLBACK");
            client.release();
          } catch (err) {
            client.release(err instanceof Error ? err : true);
            throw err;
          }
        },
      };
    },
    () => pool.end(),
  );
}

/** A single-connection Postgres (PGlite): statements and transactions take turns. */
export function serialPostgres(q: PgQueryable, onClose?: () => Promise<void>): PostgresStore {
  const lock = new Mutex();
  const locked: PgQueryable = {
    query: (text, params) => lock.run(() => q.query(text, params)),
    exec: q.exec ? (sql) => lock.run(() => q.exec!(sql)) : undefined,
  };
  return new PostgresStore(
    locked,
    () =>
      new Promise((resolveOpen, rejectOpen) => {
        void lock.run(
          () =>
            new Promise<void>((release) => {
              void q.query("BEGIN").then(
                () =>
                  resolveOpen({
                    q,
                    async finish(ok) {
                      try {
                        await q.query(ok ? "COMMIT" : "ROLLBACK");
                      } finally {
                        release();
                      }
                    },
                  }),
                (err) => {
                  // No transaction to finish: let the next statement have the connection.
                  release();
                  rejectOpen(err);
                },
              );
            }),
        );
      }),
    onClose,
  );
}

// ---------------------------------------------------------------------------
// Migrations

export async function migrate(store: Store): Promise<void> {
  const ddl = (sql: string) => (store.kind === "postgres" ? toPostgresDdl(sql) : sql);
  const work = async (s: Store) => {
    await s.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)`);
    const applied = new Set((await s.all<{ version: number }>("SELECT version FROM schema_migrations")).map((r) => Number(r.version)));
    for (const m of MIGRATIONS) {
      if (applied.has(m.version)) continue;
      await s.tx(async (t) => {
        await t.exec(ddl(m.sql));
        await t.run("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)", m.version, m.name, new Date().toISOString());
      });
      log.info("database migration applied", { component: "db", version: m.version, name: m.name, driver: store.kind });
    }
  };
  if (store.kind === "postgres") {
    // Several servers may start together: one migrates, the others wait.
    await store.tx(async (t) => {
      await t.get("SELECT pg_advisory_xact_lock(7243001)");
      await work(t);
    });
  } else {
    await work(store);
  }
}

/**
 * Postgres only: switch on row-level security for every table in `public`.
 * Supabase exposes that schema through its web API (anon/authenticated
 * roles); with RLS on and no policies, those roles see nothing. The app
 * connects as the tables' owner, which RLS does not restrict (no FORCE).
 * Runs at every start, so tables added by later migrations are covered.
 */
export async function enableRowLevelSecurity(store: Store): Promise<void> {
  if (store.kind !== "postgres") return;
  const open = await store.all<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity");
  for (const { tablename } of open) {
    await store.exec(`ALTER TABLE public."${tablename.replace(/"/g, '""')}" ENABLE ROW LEVEL SECURITY`);
  }
  if (open.length) log.info("row-level security enabled", { component: "db", tables: open.length });
}

// ---------------------------------------------------------------------------
// The process-wide store

const g = globalThis as unknown as { __tareekhStore?: Promise<Store> };

async function openConfigured(): Promise<Store> {
  const url = config.db.url;
  const store = url ? await openPostgres(url) : openSqlite(path.resolve(config.dataDir, "tareekh.db"));
  await migrate(store);
  await enableRowLevelSecurity(store);
  log.info("database ready", { component: "db", driver: store.kind, ...(url ? { host: safeHost(url) } : { file: path.resolve(config.dataDir, "tareekh.db") }) });
  return store;
}

/** A Postgres store at this URL, migrated and with row-level security on. */
export async function openPostgresStore(url: string): Promise<Store> {
  const s = await openPostgres(url);
  await migrate(s);
  await enableRowLevelSecurity(s);
  return s;
}

/** The host of a database URL, for logs: never the user name or password. */
function safeHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "(unparsable DATABASE_URL)";
  }
}

/** The process-wide store, opened (and migrated) on first use. */
export function store(): Promise<Store> {
  g.__tareekhStore ??= openConfigured().catch((err) => {
    g.__tareekhStore = undefined;
    throw err;
  });
  return g.__tareekhStore;
}

export const TABLES = ["sessions", "cases", "case_snapshots", "case_events", "subscriptions", "outbox", "turns", "assist_requests", "audio_cache", "leases", "photo_readings", "people", "session_links", "link_codes", "case_file", "usage_daily", "case_diary", "my_cases", "lawyers", "lawyer_sessions", "lawyer_invites", "lawyer_share_codes", "lawyer_clients", "case_update_requests", "lawyer_messages", "provider_switches", "users", "user_sessions", "user_telegram", "case_stories"];
const gt = globalThis as unknown as { __tareekhTestPg?: Promise<Store> };

/**
 * Tests: a fresh, empty database. SQLite in memory by default; with
 * TAREEKH_TEST_DB=pglite, a real Postgres (PGlite, in-process) reused across
 * tests and emptied each time; with TAREEKH_TEST_DB=postgres, DATABASE_URL.
 */
export async function useMemoryDbForTests(): Promise<Store> {
  const mode = process.env.TAREEKH_TEST_DB;
  if (mode === "postgres" && isSupabaseHost(process.env.DATABASE_URL ?? "")) {
    throw new Error("TAREEKH_TEST_DB=postgres empties every table before each test: refusing to run it against Supabase. Use TAREEKH_TEST_DB=pglite, or a throwaway local Postgres.");
  }
  if (mode === "pglite" || mode === "postgres") {
    gt.__tareekhTestPg ??= (async () => {
      let s: Store;
      if (mode === "pglite") {
        // Registered by tests/setup.ts, so the app build never pulls PGlite in.
        const open = (globalThis as unknown as { __tareekhPglite?: () => Promise<Store> }).__tareekhPglite;
        if (!open) throw new Error("TAREEKH_TEST_DB=pglite needs tests/setup.ts");
        s = await open();
      } else {
        s = await openPostgres(process.env.DATABASE_URL!);
      }
      await migrate(s);
      await enableRowLevelSecurity(s);
      return s;
    })();
    const s = await gt.__tareekhTestPg;
    await s.exec(`TRUNCATE ${TABLES.join(", ")} RESTART IDENTITY`);
    g.__tareekhStore = Promise.resolve(s);
    return s;
  }
  const s = openSqlite(":memory:");
  await migrate(s);
  g.__tareekhStore = Promise.resolve(s);
  return s;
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

/** Postgres returns COUNT(*) and BIGSERIAL ids as strings; SQLite as numbers. */
export const num = (v: unknown): number => Number(v ?? 0);
