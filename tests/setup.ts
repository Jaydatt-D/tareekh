// With TAREEKH_TEST_DB=pglite, give the storage layer a real Postgres
// (PGlite, compiled to WASM, in-process). Kept out of src/ so the app build
// never includes PGlite.

import { serialPostgres, type PgQueryable } from "@/platform/db";

if (process.env.TAREEKH_TEST_DB === "pglite") {
  (globalThis as unknown as { __tareekhPglite?: () => Promise<unknown> }).__tareekhPglite = async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite();
    return serialPostgres(db as unknown as PgQueryable, () => db.close());
  };
}
