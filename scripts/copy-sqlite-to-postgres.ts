// npm run db:copy [-- --replace]
// Copies data/tareekh.db (read only) into the Postgres in DATABASE_URL
// (Supabase), then prints the row count of every table on both sides.

import fs from "node:fs";
import path from "node:path";
import { copyDatabase } from "@/platform/copy-db";
import { openPostgresStore, openSqlite } from "@/platform/db";

async function main() {
  if (fs.existsSync(".env")) process.loadEnvFile(".env");
  const url = process.env.DATABASE_URL;
  if (!url || !/^postgres(ql)?:\/\//.test(url)) {
    console.error("Set DATABASE_URL in .env to your Supabase session-pooler connection string first.");
    process.exit(1);
  }
  const file = path.resolve(process.env.DATA_DIR ?? "./data", "tareekh.db");
  if (!fs.existsSync(file)) {
    console.error(`No local database at ${file}.`);
    process.exit(1);
  }
  const replace = process.argv.includes("--replace");
  console.log(`Copying ${file} → ${new URL(url).host}${replace ? " (replacing what is there)" : ""}…`);

  const from = openSqlite(file, { readOnly: true });
  const to = await openPostgresStore(url);
  try {
    const report = await copyDatabase(from, to, { replace });
    console.log("");
    console.log("table".padEnd(18) + "local".padStart(7) + "supabase".padStart(10));
    for (const r of report) console.log(r.table.padEnd(18) + String(r.source).padStart(7) + String(r.target).padStart(10));
    console.log(`\nDone: ${report.reduce((n, r) => n + r.target, 0)} rows copied, every count matches.`);
  } finally {
    await from.close();
    await to.close();
  }
}

main().catch((err: Error) => {
  // Never print the connection string.
  console.error(`Copy failed: ${err.message.replace(/postgres(ql)?:\/\/\S+/g, "<DATABASE_URL>")}`);
  process.exit(1);
});
