// A mistake in one setting must not throw away the others: above all, a
// typo elsewhere must never switch the app off its database.

import { afterEach, describe, expect, it, vi } from "vitest";
import { config, reloadConfig } from "@/platform/config";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
  reloadConfig();
  vi.restoreAllMocks();
});

describe("config", () => {
  it("an invalid value falls back for that setting only, and names it without its value", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    process.env.TAREEKH_ROLE = "Web";
    process.env.DATABASE_URL = "postgresql://postgres.ref:secretpw@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres";
    process.env.DB_POOL_SIZE = "4";
    reloadConfig();
    expect(config.db.url).toBe(process.env.DATABASE_URL);
    expect(config.db.poolSize).toBe(4);
    expect(config.role).toBe("all");
    const said = warn.mock.calls.flat().join(" ");
    expect(said).toContain("TAREEKH_ROLE");
    expect(said).not.toContain("secretpw");
  });
});
