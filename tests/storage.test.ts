// Storage, on whichever driver the run uses: SQLite (default),
// TAREEKH_TEST_DB=pglite (Postgres in-process) or TAREEKH_TEST_DB=postgres
// (DATABASE_URL; CI runs this against a real Postgres service).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { migrate, numberPlaceholders, toPostgresDdl, useMemoryDbForTests, type Store } from "@/platform/db";
import { outbox } from "@/platform/repositories/outbox";
import { leases } from "@/platform/repositories/leases";
import { audioStore } from "@/platform/repositories/audio";
import { sessions, newSession } from "@/platform/repositories/sessions";
import { cases } from "@/platform/repositories/cases";
import { sampleCases } from "@/adapters/courts/sample-data";

let db: Store;
beforeEach(async () => {
  db = await useMemoryDbForTests();
});

describe("SQL translation for Postgres", () => {
  it("numbers placeholders, leaving quoted text alone", () => {
    expect(numberPlaceholders("SELECT * FROM t WHERE a = ? AND b = '?' AND c IN (?, ?)")).toBe("SELECT * FROM t WHERE a = $1 AND b = '?' AND c IN ($2, $3)");
  });
  it("translates the two non-portable DDL types", () => {
    expect(toPostgresDdl("id INTEGER PRIMARY KEY AUTOINCREMENT, data BLOB NOT NULL")).toBe("id BIGSERIAL PRIMARY KEY, data BYTEA NOT NULL");
  });
});

describe(`store (${process.env.TAREEKH_TEST_DB ?? "sqlite"})`, () => {
  it("uses the driver the run asked for", () => {
    expect(db.kind).toBe(process.env.TAREEKH_TEST_DB ? "postgres" : "sqlite");
  });

  it("migrations are idempotent", async () => {
    await migrate(db);
    const versions = await db.all<{ version: unknown }>("SELECT version FROM schema_migrations ORDER BY version");
    expect(versions.map((v) => Number(v.version))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });

  it("migration 9 adds the case diary", async () => {
    expect(await db.all("SELECT * FROM case_diary")).toEqual([]);
  });

  it("migration 6 adds the tables for linking, the case file and usage", async () => {
    for (const table of ["people", "session_links", "link_codes", "case_file", "usage_daily"]) {
      expect(await db.all(`SELECT * FROM ${table}`), table).toEqual([]);
    }
  });

  it("a failed transaction leaves nothing behind", async () => {
    await expect(
      db.tx(async (t) => {
        await t.run("INSERT INTO leases (name, holder, expires_at) VALUES (?, ?, ?)", "x", "a", "2999-01-01");
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await db.get("SELECT * FROM leases WHERE name = ?", "x")).toBeUndefined();
  });

  it.runIf(process.env.TAREEKH_TEST_DB === "pglite" || process.env.TAREEKH_TEST_DB === "postgres")("postgres: every app table has row-level security", async () => {
    const unlocked = await db.all<{ relname: string }>(
      "SELECT relname FROM pg_class WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace AND NOT relrowsecurity",
    );
    expect(unlocked.map((r) => r.relname)).toEqual([]);
    // The owner (the app) is not blocked.
    await db.run("INSERT INTO sessions (id, channel, state_json, updated_at) VALUES (?, ?, ?, ?)", "rls", "web", "{}", "2026-12-10");
    expect(await db.get("SELECT id FROM sessions WHERE id = ?", "rls")).toEqual({ id: "rls" });
  });

  it("counts come back as numbers", async () => {
    await sessions.save(newSession("s1", "web"));
    expect(await sessions.count()).toBe(1);
    await cases.upsert(sampleCases()[0], { track: true });
    expect(await cases.count()).toMatchObject({ total: 1, tracked: 1 });
  });
});

describe("outbox claims", () => {
  const due = (i: number) =>
    outbox.enqueue({ kind: "reminder", cnr: "BRPT010012342023", contact: `+91980000000${i}`, channel: "whatsapp", lang: "hi", text: `m${i}`, scheduledFor: "2000-01-01T00:00:00.000Z", dedupeKey: `k${i}` });

  it("concurrent dispatchers never claim the same message twice", async () => {
    for (let i = 0; i < 9; i++) await due(i);
    const claims = await Promise.all([outbox.claimDue(9), outbox.claimDue(9), outbox.claimDue(9)]);
    const ids = claims.flat().map((c) => c.id);
    expect(ids.length).toBe(9);
    expect(new Set(ids).size).toBe(9);
    expect(claims.flat().every((c) => c.status === "sending" && c.attempts === 1)).toBe(true);
  });

  it("a dedupe key makes re-queueing a no-op", async () => {
    const a = await due(1);
    const b = await due(1);
    expect(b?.id).toBe(a?.id);
    expect((await outbox.list()).length).toBe(1);
  });
});

describe("leases", () => {
  it("one holder at a time; taken over after it expires; renewed by its holder", async () => {
    const t0 = new Date("2030-01-01T00:00:00Z");
    expect(await leases.acquire("case-watch", "worker-a", 60_000, t0)).toBe(true);
    expect(await leases.acquire("case-watch", "worker-b", 60_000, new Date(t0.getTime() + 1000))).toBe(false);
    expect(await leases.acquire("case-watch", "worker-a", 60_000, new Date(t0.getTime() + 2000))).toBe(true);
    expect(await leases.acquire("case-watch", "worker-b", 60_000, new Date(t0.getTime() + 120_000))).toBe(true);
  });
});

describe("audio", () => {
  it("stores and returns the exact bytes", async () => {
    const bytes = Buffer.from([0x49, 0x44, 0x33, 0, 1, 2, 250, 255]);
    const id = "a".repeat(40);
    expect(await audioStore.has(id)).toBe(false);
    await audioStore.put(id, bytes, "audio/mpeg", null);
    const got = await audioStore.get(id);
    expect(got?.mime).toBe("audio/mpeg");
    expect(got?.data.equals(bytes)).toBe(true);
  });
});

// "Today" for hearings is India's date. Just after midnight IST, UTC is
// still on the previous day: yesterday's hearing must not count as coming up.
describe("upcoming hearings use India's date", () => {
  afterEach(() => vi.useRealTimers());

  it("just after midnight IST, yesterday's hearing is not upcoming", async () => {
    await useMemoryDbForTests();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T19:00:00Z")); // 11 Dec, 00:30 IST
    const [base] = sampleCases(new Date("2026-12-10T19:00:00Z"));
    await cases.upsert({ ...base, nextHearing: { ...base.nextHearing!, date: "2026-12-10" } }, { track: true });
    expect((await cases.count()).upcoming7d).toBe(0);
  });
});
