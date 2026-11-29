// Liveness for Docker: the process is up and the database answers.

import { getDb } from "@/platform/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    getDb().prepare("SELECT 1").get();
    return Response.json({ ok: true, ts: new Date().toISOString() });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 503 });
  }
}
