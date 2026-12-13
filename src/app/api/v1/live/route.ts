// GET ?scope=person|lawyer|console → { v }: changes when something a page of
// that kind shows has changed (a lawyer's update, an accepted one, a request
// for help, a reminder sent). Pages ask every few seconds and redraw on a change.

import { route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { liveVersion, type LiveScope } from "@/platform/repositories/live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SCOPES: LiveScope[] = ["person", "lawyer", "console"];

export const GET = route("live", async (req) => {
  enforce(`live:${clientIp(req)}`, LIMITS.livePerIp);
  const asked = new URL(req.url).searchParams.get("scope") as LiveScope | null;
  const scope = asked && SCOPES.includes(asked) ? asked : "person";
  return Response.json({ v: await liveVersion(scope) }, { headers: { "cache-control": "no-store" } });
});
