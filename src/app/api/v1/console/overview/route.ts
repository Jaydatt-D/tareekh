import { requireConsole, route } from "@/platform/http";
import { overview } from "@/services/console-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route("console.overview", async (req) => {
  requireConsole(req);
  return Response.json(await overview());
});
