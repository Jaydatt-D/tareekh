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
  // Numbered keys too (FIRECRAWL_API_KEY_2 … _20, ECOURTSINDIA_API_KEY_3, …).
  if (/_API_KEYS?(_\d+)?$|_API_TOKEN(_\d+)?$|_AUTH_TOKEN$|_BOT_TOKEN$|_SECRET$|^CLOUDFLARE_|^TWILIO_|^ANTHROPIC_|^SARVAM_|^FIRECRAWL_|^ECOURTS/.test(k)) delete process.env[k];
  else if (k === "DATABASE_URL" && !testPostgres) delete process.env[k];
}
// And no test reaches the internet by accident: a request to anywhere but this
// machine fails at once. A test that needs a provider stubs fetch itself
// (vi.stubGlobal / vi.spyOn), which takes the place of this.
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (["localhost", "127.0.0.1", "[::1]", "x"].includes(url.hostname)) return realFetch(input, init);
  throw new Error(`Tests may not reach ${url.host}: stub fetch in the test.`);
}) as typeof fetch;

process.env.TTS_ORDER = "browser";
process.env.STT_ORDER = "browser";

if (process.env.TAREEKH_TEST_DB === "pglite") {
  (globalThis as unknown as { __tareekhPglite?: () => Promise<unknown> }).__tareekhPglite = async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite();
    return serialPostgres(db as unknown as PgQueryable, () => db.close());
  };
}
