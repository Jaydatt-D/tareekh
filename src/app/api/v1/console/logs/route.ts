import { requireConsole, route } from "@/platform/http";
import { recentLogs, type LogLevel } from "@/platform/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route("console.logs", async (req) => {
  requireConsole(req);
  const params = new URL(req.url).searchParams;
  const level = params.get("level") as LogLevel | null;
  return Response.json({
    logs: recentLogs({
      limit: Math.min(500, Number(params.get("limit")) || 200),
      level: level && ["debug", "info", "warn", "error"].includes(level) ? level : "debug",
      component: params.get("component") ?? undefined,
    }),
  });
});
