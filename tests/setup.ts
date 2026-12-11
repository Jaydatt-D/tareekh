// With TAREEKH_TEST_DB=pglite, give the storage layer a real Postgres
// (PGlite, compiled to WASM, in-process). Kept out of src/ so the app build
// never includes PGlite.

import { serialPostgres, type PgQueryable } from "@/platform/db";

// Tests never spend paid APIs or touch the live database, even when the shell
// has real keys exported: a test that wants a provider sets a fake key itself
// and stubs fetch. The live model check is `npm run eval:chat`, run by hand.
// DATABASE_URL stays only for TAREEKH_TEST_DB=postgres, which asks for a
// throwaway Postgres on purpose (CI's own); db.ts refuses Supabase there.
const testPostgres = process.env.TAREEKH_TEST_DB === "postgres";
for (const k of Object.keys(process.env)) {
  if (/_API_KEY$|_API_TOKEN$|_AUTH_TOKEN$|_BOT_TOKEN$|^CLOUDFLARE_|^TWILIO_|^ANTHROPIC_/.test(k)) delete process.env[k];
  else if (k === "DATABASE_URL" && !testPostgres) delete process.env[k];
}
process.env.TTS_ORDER = "browser";
process.env.STT_ORDER = "browser";

if (process.env.TAREEKH_TEST_DB === "pglite") {
  (globalThis as unknown as { __tareekhPglite?: () => Promise<unknown> }).__tareekhPglite = async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite();
    return serialPostgres(db as unknown as PgQueryable, () => db.close());
  };
}
