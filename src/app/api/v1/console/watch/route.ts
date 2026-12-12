import { requireConsole, route } from "@/platform/http";
import { outboxService } from "@/services/outbox-service";
import { runCaseWatch } from "@/services/watch-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Run Case Watch now, then send anything that became due. */
export const POST = route("console.watch", async (req) => {
  requireConsole(req);
  const report = await runCaseWatch();
  const dispatched = await outboxService.dispatchDue();
  return Response.json({ report, dispatched });
});
