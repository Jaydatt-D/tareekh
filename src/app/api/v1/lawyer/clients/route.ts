// A lawyer adds a client with the code the client gave them from their case page.

import { z } from "zod";
import { readJson, route } from "@/platform/http";
import { enforce } from "@/platform/rate-limit";
import { requireLawyer } from "@/services/lawyer-auth";
import { lawyerSide } from "@/services/lawyer-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route("lawyer.clients", async (req) => {
  const lawyer = await requireLawyer(req);
  // Guessing six-digit codes is slow on purpose.
  enforce(`lawyer-code:${lawyer.id}`, { capacity: 10, perMinute: 5 });
  const body = await readJson(req, (v) => z.object({ code: z.string().min(6).max(12) }).parse(v));
  return Response.json({ link: await lawyerSide.addClient(lawyer.id, body.code) });
});
