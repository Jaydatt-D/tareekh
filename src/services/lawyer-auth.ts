// Lawyer sign-in for API routes and pages: the session cookie, checked
// against lawyer_sessions on every request.

import { headers } from "next/headers";
import { config } from "@/platform/config";
import { AppError } from "@/platform/errors";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { LAWYER_COOKIE, lawyerAccounts, lawyerToken, type Lawyer } from "@/services/lawyer-service";

export async function requireLawyer(req: Request): Promise<Lawyer> {
  enforce(`lawyer:${clientIp(req)}`, LIMITS.consolePerIp);
  const lawyer = await lawyerAccounts.fromToken(lawyerToken(req.headers.get("cookie")));
  if (!lawyer) throw new AppError("UNAUTHORIZED", "Sign in again.");
  return lawyer;
}

/** For server pages: the signed-in lawyer, or null. */
export async function currentLawyer(): Promise<Lawyer | null> {
  return lawyerAccounts.fromToken(lawyerToken((await headers()).get("cookie")));
}

export function sessionCookie(req: Request, token: string | null): string {
  const https = config.publicBaseUrl.startsWith("https://") || req.headers.get("x-forwarded-proto") === "https" || new URL(req.url).protocol === "https:";
  const secure = https ? "; Secure" : "";
  return token ? `${LAWYER_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200${secure}` : `${LAWYER_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}
