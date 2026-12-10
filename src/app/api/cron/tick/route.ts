// The background beat for serverless hosts. Called every minute by Supabase
// (pg_cron + pg_net, set up with `npm run supabase:cron`) and once a day by
// Vercel Cron, both with `Authorization: Bearer <CRON_SECRET>`.

import crypto from "node:crypto";
import { config } from "@/platform/config";
import { tick } from "@/services/tick";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(header: string | null, secret: string): boolean {
  const given = Buffer.from(header ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

export async function GET(req: Request) {
  const secret = config.cron.secret;
  if (!secret) return new Response("Not set up", { status: 404 });
  if (!authorized(req.headers.get("authorization"), secret)) return new Response("Unauthorized", { status: 401 });
  return Response.json(await tick());
}
