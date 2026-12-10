// Connection options for node-postgres. Supabase requires TLS, and its
// certificates are signed by Supabase's own root CA, so the CA is loaded and
// the certificate verified (never rejectUnauthorized: false). Other hosts
// (local Postgres, PGlite) are left exactly as given.
//
// The URL is read with node-postgres's own parser, so the host checked here
// is the host it will connect to (including the ?host= form), and every TLS
// setting in the URL (ssl=0, sslmode=disable…) is dropped in favour of ours.

import fs from "node:fs";
import path from "node:path";
import { parse } from "pg-connection-string";

export const DEFAULT_CA_PATH = path.join("certs", "supabase-ca.crt");

const TLS_KEYS = ["ssl", "sslmode", "sslcert", "sslkey", "sslrootcert", "sslnegotiation", "uselibpqcompat"];

/** The URL without its TLS settings (the parser would otherwise read the files they name). */
function withoutTls(url: string): string {
  const q = url.indexOf("?");
  if (q < 0) return url;
  const kept = url
    .slice(q + 1)
    .split("&")
    .filter((pair) => pair && !TLS_KEYS.includes(decodeURIComponent(pair.split("=")[0]).toLowerCase()));
  return kept.length ? `${url.slice(0, q)}?${kept.join("&")}` : url.slice(0, q);
}

function hostOf(url: string): string {
  try {
    return (parse(withoutTls(url)).host ?? "").toLowerCase().replace(/\.$/, "");
  } catch {
    return "";
  }
}

export function isSupabaseHost(url: string): boolean {
  const host = hostOf(url);
  return host.endsWith(".supabase.com") || host.endsWith(".supabase.co");
}

type Verified = { ssl: { ca: string; rejectUnauthorized: true } } & Record<string, unknown>;

export function pgConnectOptions(url: string, caPath?: string): { connectionString: string } | Verified {
  if (!isSupabaseHost(url)) return { connectionString: url };
  const fields: Record<string, unknown> = { ...parse(withoutTls(url)) };
  for (const key of TLS_KEYS) delete fields[key];
  for (const [key, value] of Object.entries(fields)) if (value === null || value === undefined || value === "") delete fields[key];
  fields.host = hostOf(url);
  if (typeof fields.port === "string") fields.port = Number(fields.port);
  // The certificate itself (pasted into a hosting dashboard such as Vercel's,
  // where a one-line setting turns its newlines into "\n"), or a path to it.
  const pasted = caPath?.trim();
  if (pasted?.startsWith("-----BEGIN")) return { ...fields, ssl: { ca: pasted.replace(/\\n/g, "\n"), rejectUnauthorized: true } };
  // The ignore comment stops the build from tracing the whole project; the
  // certificate is shipped explicitly (outputFileTracingIncludes in next.config).
  const file = path.resolve(/*turbopackIgnore: true*/ process.cwd(), caPath || DEFAULT_CA_PATH);
  if (!fs.existsSync(file)) {
    throw new Error(
      `Supabase needs its CA certificate at ${file}. In the Supabase dashboard open Project Settings → Database → SSL Configuration → Download Certificate and save it there (or set DATABASE_CA_CERT).`,
    );
  }
  return { ...fields, ssl: { ca: fs.readFileSync(file, "utf8"), rejectUnauthorized: true } };
}
