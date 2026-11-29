import { AppError } from "@/platform/errors";
import { requireConsole, route } from "@/platform/http";
import { outboxService } from "@/services/outbox-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route<{ params: Promise<{ id: string }> }>("console.outbox.send", async (req, ctx) => {
  requireConsole(req);
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) throw new AppError("INVALID_INPUT");
  const item = await outboxService.sendNow(id);
  if (!item) throw new AppError("NOT_FOUND");
  return Response.json({ item });
});
