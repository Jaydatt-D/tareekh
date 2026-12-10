// Supabase connections: encrypted and verified against Supabase's root CA,
// whatever the connection string says. Checked on the settings node-postgres
// actually uses, not on the text of the URL.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { isSupabaseHost, pgConnectOptions } from "@/platform/db-ssl";

const HOST = "aws-1-ap-northeast-1.pooler.supabase.com";
const POOLER = `postgresql://postgres.ref:p@${HOST}:5432/postgres`;

function tempCa(text = "CA"): string {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ca-")), "ca.crt");
  fs.writeFileSync(file, text);
  return file;
}

/** What node-postgres will really do with these options. */
function effective(url: string) {
  const c = new pg.Client(pgConnectOptions(url, tempCa())) as unknown as { connectionParameters: { host: string; port: number; user: string; database: string; ssl: unknown } };
  return c.connectionParameters;
}

describe("pgConnectOptions", () => {
  it("non-Supabase URL is passed through unchanged with no ssl", () => {
    expect(pgConnectOptions("postgres://u:p@localhost:5432/db")).toEqual({ connectionString: "postgres://u:p@localhost:5432/db" });
  });

  it("Supabase URL is verified against the CA", () => {
    const p = effective(POOLER);
    expect(p.ssl).toEqual({ ca: "CA", rejectUnauthorized: true });
    expect([p.host, p.port, p.user, p.database]).toEqual([HOST, 5432, "postgres.ref", "postgres"]);
  });

  it.each([
    ["sslmode=require", `${POOLER}?sslmode=require&sslrootcert=x`],
    ["ssl=0 (would mean no encryption)", `${POOLER}?ssl=0`],
    ["sslmode=disable", `${POOLER}?sslmode=disable`],
    ["uselibpqcompat", `${POOLER}?uselibpqcompat=true&sslmode=require`],
    ["a trailing dot on the host", `postgresql://postgres.ref:p@${HOST}.:5432/postgres`],
    ["the host given as ?host=", `postgresql://postgres.ref:p@/postgres?host=${HOST}`],
  ])("still verified with %s", (_, url) => {
    expect(effective(url).ssl).toEqual({ ca: "CA", rejectUnauthorized: true });
  });

  it("other connection settings in the URL are kept", () => {
    const c = new pg.Client(pgConnectOptions(`${POOLER}?application_name=tareekh`, tempCa())) as unknown as { connectionParameters: { application_name: string } };
    expect(c.connectionParameters.application_name).toBe("tareekh");
  });

  it("DATABASE_CA_CERT may hold the certificate itself (for hosts like Vercel)", () => {
    const pem = "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----";
    const c = new pg.Client(pgConnectOptions(POOLER, pem)) as unknown as { connectionParameters: { ssl: unknown } };
    expect(c.connectionParameters.ssl).toEqual({ ca: pem, rejectUnauthorized: true });
    // Pasted into a one-line setting, the newlines arrive as a literal backslash-n.
    const oneLine = pgConnectOptions(POOLER, pem.replace(/\n/g, "\\n")) as { ssl: { ca: string } };
    expect(oneLine.ssl.ca).toBe(pem);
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
    expect(isSupabaseHost(`postgresql://u:p@${HOST}.:5432/postgres`)).toBe(true);
    expect(isSupabaseHost(`postgresql://u:p@/postgres?host=${HOST}`)).toBe(true);
    expect(isSupabaseHost("postgres://u:p@supabase.com.evil.example/db")).toBe(false);
    expect(isSupabaseHost("postgres://u:p@localhost/db")).toBe(false);
  });
});
