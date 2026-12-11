// Lawyer sign-in (enrolment number and password) and sign-out.

import { z } from "zod";
import { AppError } from "@/platform/errors";
import { readJson, route } from "@/platform/http";
import { clientIp, enforce, hasToken, take, type Limit } from "@/platform/rate-limit";
import { sessionCookie } from "@/services/lawyer-auth";
import { lawyerAccounts, lawyerToken } from "@/services/lawyer-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Wrong passwords from anywhere, so rotating addresses does not help guessing. */
const GLOBAL_FAILURES: Limit = { capacity: 30, perMinute: 10 };

export const POST = route("lawyer.login", async (req) => {
  enforce(`lawyer-login:${clientIp(req)}`, { capacity: 10, perMinute: 5 });
  if (!hasToken("lawyer-login:global", GLOBAL_FAILURES)) throw new AppError("RATE_LIMITED");
  const body = await readJson(req, (v) => z.object({ enrolment: z.string().min(1).max(40), password: z.string().min(1).max(200) }).parse(v));
  const token = await lawyerAccounts.signIn(body.enrolment, body.password);
  if (!token) {
    take("lawyer-login:global", GLOBAL_FAILURES);
    throw new AppError("UNAUTHORIZED", "Wrong enrolment number or password.");
  }
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", sessionCookie(req, token));
  return res;
});

export const DELETE = route("lawyer.logout", async (req) => {
  const token = lawyerToken(req.headers.get("cookie"));
  if (token) await lawyerAccounts.signOut(token);
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", sessionCookie(req, null));
  return res;
});
