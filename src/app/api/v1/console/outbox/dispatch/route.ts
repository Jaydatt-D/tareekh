import { requireConsole, route } from "@/platform/http";
import { outboxService } from "@/services/outbox-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Send every message that is due now (the outbox's "Send due now"). */
export const POST = route("console.outbox.dispatch", async (req) => {
  requireConsole(req);
  const dispatched = await outboxService.dispatchDue();
  return Response.json({ dispatched });
});
