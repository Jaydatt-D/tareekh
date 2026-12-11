// The operator adds a lawyer (no password yet: see [id]/invite).

import { z } from "zod";
import { readJson, requireConsole, route } from "@/platform/http";
import { lawyerAccounts } from "@/services/lawyer-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route("console.lawyers", async (req) => {
  requireConsole(req);
  const body = await readJson(req, (v) => z.object({ name: z.string().min(2).max(80), enrolment: z.string().min(3).max(40), phone: z.string().max(20).optional() }).parse(v));
  const lawyer = await lawyerAccounts.create(body);
  return Response.json({ lawyer, invite: await lawyerAccounts.invite(lawyer.id) });
});
