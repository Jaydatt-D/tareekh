// Signing in to Tareekh with an ID and a name (no password).
//   GET                              → { user: { id, name } | null }
//   POST   { id, name, create? }     → signs in; 404 { problem: "not_found" } for an ID nobody has
//                                       (sent again with create: true to make it),
//                                       409 { problem: "mismatch" } when the name doesn't match the ID
//   DELETE                           → signs out

import { z } from "zod";
import { AppError } from "@/platform/errors";
import { route } from "@/platform/http";
import { clientIp, enforce, hasToken, take, type Limit } from "@/platform/rate-limit";
import { accountCookies, accounts, userOf, userToken } from "@/services/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Many people can share one address (a venue's Wi-Fi, a family router), so a
// right ID and name always goes through; what is limited is what an attacker
// needs a lot of: guesses that miss, and new accounts.
/** Tries from one address, right or wrong: only a flood is stopped. */
const PER_IP: Limit = { capacity: 120, perMinute: 60 };
/** IDs nobody has, and wrong names, from one address. */
const MISSES_PER_IP: Limit = { capacity: 20, perMinute: 10 };
/** New accounts from one address. */
const NEW_PER_IP: Limit = { capacity: 60, perMinute: 30 };
/** Wrong names from anywhere, so trying many IDs from many addresses is slowed too. */
const GLOBAL_MISSES: Limit = { capacity: 60, perMinute: 20 };

const Body = z.object({ id: z.string().max(64), name: z.string().max(120), create: z.boolean().optional() });

export const GET = route("account", async (req) => {
  const user = await userOf(req);
  return Response.json({ user: user ? { id: user.id, name: user.name } : null });
});

export const POST = route("account", async (req) => {
  const ip = clientIp(req);
  enforce(`account:${ip}`, PER_IP);
  if (!hasToken(`account-miss:${ip}`, MISSES_PER_IP) || !hasToken("account:global", GLOBAL_MISSES)) throw new AppError("RATE_LIMITED");
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ problem: "bad_id" }, { status: 400 });
  const create = parsed.data.create === true;
  if (create && !hasToken(`account-new:${ip}`, NEW_PER_IP)) throw new AppError("RATE_LIMITED");
  const res = await accounts.signIn(parsed.data.id, parsed.data.name, create);
  if ("problem" in res) {
    if (res.problem === "not_found" || res.problem === "mismatch") take(`account-miss:${ip}`, MISSES_PER_IP);
    if (res.problem === "mismatch") take("account:global", GLOBAL_MISSES);
    const status = res.problem === "not_found" ? 404 : res.problem === "mismatch" ? 409 : 400;
    return Response.json({ problem: res.problem }, { status });
  }
  if (res.created) take(`account-new:${ip}`, NEW_PER_IP);
  // A new sign-in on this browser ends the one before it.
  await accounts.signOut(userToken(req.headers.get("cookie")));
  const out = Response.json({ user: res.user, created: res.created });
  for (const c of accountCookies(req, { token: res.token, user: res.user })) out.headers.append("Set-Cookie", c);
  return out;
});

export const DELETE = route("account", async (req) => {
  await accounts.signOut(userToken(req.headers.get("cookie")));
  const out = Response.json({ ok: true });
  for (const c of accountCookies(req, null)) out.headers.append("Set-Cookie", c);
  return out;
});
