// A lawyer sets their password with the one-time code the operator gave them.

import { z } from "zod";
import { readJson, route } from "@/platform/http";
import { clientIp, enforce } from "@/platform/rate-limit";
import { sessionCookie } from "@/services/lawyer-auth";
import { lawyerAccounts } from "@/services/lawyer-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route("lawyer.join", async (req) => {
  enforce(`lawyer-join:${clientIp(req)}`, { capacity: 10, perMinute: 5 });
  const body = await readJson(req, (v) => z.object({ code: z.string().min(4).max(20), password: z.string().min(10).max(200) }).parse(v));
  const lawyer = await lawyerAccounts.join(body.code, body.password);
  const token = await lawyerAccounts.signIn(lawyer.enrolment, body.password);
  const res = Response.json({ ok: true });
  if (token) res.headers.append("Set-Cookie", sessionCookie(req, token));
  return res;
});
