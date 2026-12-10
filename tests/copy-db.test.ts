// Copying the local SQLite database into Postgres (Supabase). The target is
// a real Postgres (PGlite), so this file runs under `npm run test:pg`.

import { beforeEach, describe, expect, it } from "vitest";
import { copyDatabase } from "@/platform/copy-db";
import { migrate, openSqlite, useMemoryDbForTests, type Store } from "@/platform/db";

const onPostgres = process.env.TAREEKH_TEST_DB === "pglite" || process.env.TAREEKH_TEST_DB === "postgres";

const turn = (id: number) => [id, "s1", "web", "text", "hello", "hi", "case_lookup", "rules", "answer", "Your next date…", null, null, "{}", "{}", null, `2026-12-0${id}T10:00:00Z`];
const TURN_SQL =
  "INSERT INTO turns (id, session_id, channel, input_kind, transcript, lang, intent, understood_by, reply_kind, reply_text, cnr, grounded_by, providers_json, timings_json, request_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";

async function seededSqlite(): Promise<Store> {
  const s = openSqlite(":memory:");
  await migrate(s);
  await s.run("INSERT INTO sessions (id, channel, state_json, updated_at) VALUES (?, ?, ?, ?)", "s1", "web", "{}", "2026-12-01T10:00:00Z");
  for (const id of [1, 2, 3]) await s.run(TURN_SQL, ...turn(id));
  await s.run(
    "INSERT INTO cases (cnr, record_json, source_kind, provider, observed_at, next_date, stage, disposed, tracked, first_seen_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    "BRPT010012342023", "{}", "sample", "sample", "2026-12-01", "2026-12-11", "evidence", 0, 1, "2026-12-01", "2026-12-01",
  );
  await s.run("INSERT INTO audio_cache (id, mime, data, created_at) VALUES (?, ?, ?, ?)", "a1", "audio/mpeg", new Uint8Array([0, 255, 7]), "2026-12-01");
  return s;
}

describe.runIf(onPostgres)("copyDatabase (SQLite → Postgres)", () => {
  let to: Store;
  let from: Store;
  beforeEach(async () => {
    to = await useMemoryDbForTests();
    from = await seededSqlite();
  });

  it("copies every table's rows and reports equal counts", async () => {
    const report = await copyDatabase(from, to);
    const by = Object.fromEntries(report.map((r) => [r.table, r]));
    expect(by.sessions).toEqual({ table: "sessions", source: 1, target: 1 });
    expect(by.turns).toEqual({ table: "turns", source: 3, target: 3 });
    expect(by.cases).toEqual({ table: "cases", source: 1, target: 1 });
    expect(report.every((r) => r.source === r.target)).toBe(true);
    const audio = await to.get<{ data: Uint8Array }>("SELECT data FROM audio_cache WHERE id = ?", "a1");
    expect([...audio!.data]).toEqual([0, 255, 7]);
    expect(await to.get("SELECT tracked, next_date FROM cases WHERE cnr = ?", "BRPT010012342023")).toEqual({ tracked: 1, next_date: "2026-12-11" });
  });

  it("next serial id continues after the copied ids", async () => {
    await copyDatabase(from, to);
    const row = turn(0).slice(1);
    await to.run(TURN_SQL.replace("(id, ", "(").replace("VALUES (?, ", "VALUES ("), ...row);
    const ids = (await to.all<{ id: unknown }>("SELECT id FROM turns ORDER BY id")).map((r) => Number(r.id));
    expect(ids).toEqual([1, 2, 3, 4]);
  });

  it("refuses a non-empty target", async () => {
    await copyDatabase(from, to);
    await expect(copyDatabase(from, to)).rejects.toThrow(/already has data in .*--replace/);
    expect(Number((await to.get<{ n: unknown }>("SELECT COUNT(*) AS n FROM turns"))!.n)).toBe(3);
  });

  it("replace overwrites", async () => {
    await copyDatabase(from, to);
    const report = await copyDatabase(from, to, { replace: true });
    expect(report.find((r) => r.table === "turns")).toEqual({ table: "turns", source: 3, target: 3 });
    expect(Number((await to.get<{ n: unknown }>("SELECT COUNT(*) AS n FROM sessions"))!.n)).toBe(1);
  });

  it("refuses when the two databases are at different schema versions", async () => {
    await from.run("DELETE FROM schema_migrations WHERE version = (SELECT MAX(version) FROM schema_migrations)");
    await expect(copyDatabase(from, to)).rejects.toThrow(/schema version/);
  });
});
