import { requireConsole, route } from "@/platform/http";
import { outboxService } from "@/services/outbox-service";
import { runCaseWatch } from "@/services/watch-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Run Case Watch now, then send anything that became due. */
export const POST = route("console.watch", async (req) => {
  requireConsole(req);
  const report = await runCaseWatch();
  const dispatched = await outboxService.dispatchDue();
  return Response.json({ report, dispatched });
});
