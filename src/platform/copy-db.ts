// One-off copy of the local SQLite database into Postgres (Supabase), in
// one transaction: either every row arrives or none does. Ids are kept and
// each serial sequence is moved past them, so new rows don't collide.

import { TABLES, type Param, type Row, type Store } from "@/platform/db";

export type CopyReport = { table: string; source: number; target: number }[];

const BATCH = 50;
const IGNORED = new Set(["schema_migrations", "sqlite_sequence"]);

async function count(s: Store, table: string): Promise<number> {
  return Number((await s.get<{ n: unknown }>(`SELECT COUNT(*) AS n FROM ${table}`))?.n ?? 0);
}

async function schemaVersion(s: Store): Promise<number> {
  return Number((await s.get<{ v: unknown }>("SELECT MAX(version) AS v FROM schema_migrations"))?.v ?? 0);
}

export async function copyDatabase(from: Store, to: Store, opts: { replace?: boolean } = {}): Promise<CopyReport> {
  if (from.kind !== "sqlite" || to.kind !== "postgres") throw new Error("Copy goes from SQLite to Postgres.");

  const [vFrom, vTo] = [await schemaVersion(from), await schemaVersion(to)];
  if (vFrom !== vTo) {
    throw new Error(`The local database is at schema version ${vFrom} and the target at ${vTo}. Start the app once on each so both are up to date, then copy again.`);
  }
  const local = (await from.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map((r) => r.name).filter((n) => !IGNORED.has(n));
  const unknown = local.filter((n) => !TABLES.includes(n));
  if (unknown.length) throw new Error(`The local database has tables this copy does not know: ${unknown.join(", ")}.`);

  return to.tx(async (t) => {
    if (opts.replace) {
      await t.exec(`TRUNCATE ${TABLES.join(", ")} RESTART IDENTITY`);
    } else {
      for (const table of TABLES) {
        if ((await count(t, table)) > 0) throw new Error(`Target already has data in ${table}; run with --replace to overwrite it.`);
      }
    }

    for (const table of TABLES) {
      const rows = await from.all<Row>(`SELECT * FROM ${table}`);
      for (let i = 0; i < rows.length; i += BATCH) {
        const batch = rows.slice(i, i + BATCH);
        const cols = Object.keys(batch[0]);
        const tuple = `(${cols.map(() => "?").join(", ")})`;
        const params = batch.flatMap((r) => cols.map((c) => r[c] as Param));
        await t.run(`INSERT INTO ${table} (${cols.join(", ")}) VALUES ${batch.map(() => tuple).join(", ")}`, ...params);
      }
      // A failed statement would abort the transaction, so look before asking.
      const hasId = await t.get("SELECT 1 AS ok FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ? AND column_name = 'id'", table);
      const seq = hasId ? await t.get<{ seq: string | null }>("SELECT pg_get_serial_sequence(?, 'id') AS seq", table) : undefined;
      if (seq?.seq) {
        await t.get(`SELECT setval(?, COALESCE((SELECT MAX(id) FROM ${table}), 1), (SELECT MAX(id) FROM ${table}) IS NOT NULL)`, seq.seq);
      }
    }

    const report: CopyReport = [];
    for (const table of TABLES) report.push({ table, source: await count(from, table), target: await count(t, table) });
    const off = report.filter((r) => r.source !== r.target);
    if (off.length) throw new Error(`Row counts differ: ${off.map((r) => `${r.table} ${r.source}→${r.target}`).join(", ")}`);
    return report;
  });
}
