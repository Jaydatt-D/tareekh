// Liveness for Docker: the process is up and the database answers.

import { store } from "@/platform/db";
import { config } from "@/platform/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await store();
    await db.get("SELECT 1 AS ok");
    return Response.json({ ok: true, db: db.kind, role: config.role, ts: new Date().toISOString() });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 503 });
  }
}
