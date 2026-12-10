// The Postgres test mode empties every table before each test, so it must
// never run against the real Supabase project.

import { afterEach, describe, expect, it } from "vitest";
import { useMemoryDbForTests } from "@/platform/db";

const saved = { mode: process.env.TAREEKH_TEST_DB, url: process.env.DATABASE_URL };
afterEach(() => {
  process.env.TAREEKH_TEST_DB = saved.mode;
  process.env.DATABASE_URL = saved.url;
  if (saved.mode === undefined) delete process.env.TAREEKH_TEST_DB;
  if (saved.url === undefined) delete process.env.DATABASE_URL;
});

describe.runIf(!process.env.TAREEKH_TEST_DB)("test database guard", () => {
  it("refuses TAREEKH_TEST_DB=postgres against a Supabase host, before connecting", async () => {
    process.env.TAREEKH_TEST_DB = "postgres";
    process.env.DATABASE_URL = "postgresql://postgres.ref:pw@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres";
    await expect(useMemoryDbForTests()).rejects.toThrow(/empties every table.*refusing to run it against Supabase/);
  });
});
