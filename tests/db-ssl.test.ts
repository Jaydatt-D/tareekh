// Supabase connections: encrypted and verified against Supabase's root CA.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isSupabaseHost, pgConnectOptions } from "@/platform/db-ssl";

const POOLER = "postgresql://postgres.ref:p@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres";

function tempCa(text = "CA"): string {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ca-")), "ca.crt");
  fs.writeFileSync(file, text);
  return file;
}

describe("pgConnectOptions", () => {
  it("non-Supabase URL is passed through unchanged with no ssl", () => {
    expect(pgConnectOptions("postgres://u:p@localhost:5432/db")).toEqual({ connectionString: "postgres://u:p@localhost:5432/db" });
  });

  it("Supabase URL gets the CA and verification", () => {
    const o = pgConnectOptions(POOLER, tempCa());
    expect(o.ssl).toEqual({ ca: "CA", rejectUnauthorized: true });
    expect(o.connectionString).toContain("pooler.supabase.com:5432/postgres");
  });

  it("sslmode and sslrootcert are stripped from a Supabase URL", () => {
    const o = pgConnectOptions(`${POOLER}?sslmode=require&sslrootcert=x&application_name=t`, tempCa());
    expect(o.connectionString).toContain("application_name=t");
    expect(o.connectionString).not.toMatch(/sslmode|sslrootcert/);
  });

  it("missing CA throws a message naming the path", () => {
    let message = "";
    try {
      pgConnectOptions(POOLER, path.join("certs", "nope.crt"));
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toMatch(/certs[\\/]nope\.crt.*Download Certificate/);
    expect(message).not.toContain(":p@");
  });

  it("recognises Supabase hosts only", () => {
    expect(isSupabaseHost(POOLER)).toBe(true);
    expect(isSupabaseHost("postgres://u:p@db.abc.supabase.co:5432/postgres")).toBe(true);
    expect(isSupabaseHost("postgres://u:p@supabase.com.evil.example/db")).toBe(false);
    expect(isSupabaseHost("postgres://u:p@localhost/db")).toBe(false);
  });
});
