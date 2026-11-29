// Console sign-in (only when CONSOLE_PASSWORD is set) and sign-out.

import { z } from "zod";
import { AppError } from "@/platform/errors";
import { config } from "@/platform/config";
import { CONSOLE_COOKIE, consoleCookieValue, readJson, route } from "@/platform/http";
import { clientIp, enforce } from "@/platform/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route("console.login", async (req) => {
  enforce(`login:${clientIp(req)}`, { capacity: 10, perMinute: 5 });
  // An IP-independent ceiling, so rotating addresses does not help guessing.
  enforce("login:global", { capacity: 30, perMinute: 10 });
  const { password } = await readJson(req, (v) => z.object({ password: z.string().max(200) }).parse(v));
  const value = consoleCookieValue(password);
  if (!value) throw new AppError("UNAUTHORIZED", "Wrong password.");
  const res = Response.json({ ok: true });
  // Secure whenever the site is reached over HTTPS, even if PUBLIC_BASE_URL is unset (e.g. on Vercel).
  const https =
    config.publicBaseUrl.startsWith("https://") ||
    req.headers.get("x-forwarded-proto") === "https" ||
    new URL(req.url).protocol === "https:";
  const secure = https ? "; Secure" : "";
  res.headers.append("Set-Cookie", `${CONSOLE_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200${secure}`);
  return res;
});

export const DELETE = route("console.logout", async () => {
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", `${CONSOLE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return res;
});
