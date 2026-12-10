// Connection options for node-postgres. Supabase requires TLS, and its
// certificates are signed by Supabase's own root CA, so the CA is loaded and
// the certificate verified (never rejectUnauthorized: false). Other hosts
// (local Postgres, PGlite) are left exactly as given.

import fs from "node:fs";
import path from "node:path";

export const DEFAULT_CA_PATH = path.join("certs", "supabase-ca.crt");

export function isSupabaseHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host.endsWith(".supabase.com") || host.endsWith(".supabase.co");
  } catch {
    return false;
  }
}

export function pgConnectOptions(url: string, caPath?: string): { connectionString: string; ssl?: { ca: string; rejectUnauthorized: true } } {
  if (!isSupabaseHost(url)) return { connectionString: url };
  // The ignore comment stops the build from tracing the whole project; the
  // certificate is shipped explicitly (outputFileTracingIncludes in next.config).
  const file = path.resolve(/*turbopackIgnore: true*/ process.cwd(), caPath || DEFAULT_CA_PATH);
  if (!fs.existsSync(file)) {
    throw new Error(
      `Supabase needs its CA certificate at ${file}. In the Supabase dashboard open Project Settings → Database → SSL Configuration → Download Certificate and save it there (or set DATABASE_CA_CERT).`,
    );
  }
  // URL parameters would override the ssl option in node-postgres, so the
  // TLS settings come only from here.
  const u = new URL(url);
  u.searchParams.delete("sslmode");
  u.searchParams.delete("sslrootcert");
  return { connectionString: u.toString(), ssl: { ca: fs.readFileSync(file, "utf8"), rejectUnauthorized: true } };
}
