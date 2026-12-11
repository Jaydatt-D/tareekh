// A new one-time sign-in code for a lawyer (replaces any earlier one).

import { requireConsole, route } from "@/platform/http";
import { lawyerAccounts } from "@/services/lawyer-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route<{ params: Promise<{ id: string }> }>("console.lawyer-invite", async (req, ctx) => {
  requireConsole(req);
  return Response.json({ invite: await lawyerAccounts.invite((await ctx.params).id) });
});
