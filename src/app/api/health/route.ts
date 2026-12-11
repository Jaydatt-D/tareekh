// Liveness for Docker: the process is up and the database answers.

import { store } from "@/platform/db";
import { config } from "@/platform/config";
import { log } from "@/platform/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await store();
    await db.get("SELECT 1 AS ok");
    return Response.json({ ok: true, db: db.kind, role: config.role, ts: new Date().toISOString() });
  } catch (err) {
    // The page is public: the error text can name hosts, users or files, so it goes to the log only.
    log.error("health check failed", { component: "health", err });
    return Response.json({ ok: false, error: "database unavailable" }, { status: 503 });
  }
}
