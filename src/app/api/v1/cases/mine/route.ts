// This person's case file: every case they looked up, newest first.
// DELETE { cnr } removes one (the session id comes in X-Session-Id).

import { isWebSessionId } from "@/core/session-ids";
import { route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { caseDiary } from "@/platform/repositories/case-diary";
import { caseFile } from "@/platform/repositories/case-file";
import { links } from "@/platform/repositories/links";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route("cases-mine", async (req) => {
  // A header, never the address: addresses end up in access logs.
  const sessionId = req.headers.get("x-session-id");
  if (!isWebSessionId(sessionId)) return Response.json({ error: "A valid sessionId is needed" }, { status: 400 });
  enforce(`history:${sessionId}`, LIMITS.turnPerSession);
  return Response.json({ cases: await caseFile.list(await links.conversationFor(sessionId), 20) });
});

export const DELETE = route("cases-mine", async (req) => {
  const sessionId = req.headers.get("x-session-id");
  if (!isWebSessionId(sessionId)) return Response.json({ error: "A valid sessionId is needed" }, { status: 400 });
  enforce(`history:${sessionId}`, LIMITS.turnPerSession);
  const body = (await req.json().catch(() => null)) as { cnr?: unknown } | null;
  const cnr = typeof body?.cnr === "string" && /^(?:[A-Z]{4}\d{12}|PAPER-[A-F0-9]{10})$/.test(body.cnr) ? body.cnr : null;
  if (!cnr) return Response.json({ error: "A case id is needed" }, { status: 400 });
  const owner = await links.conversationFor(sessionId);
  await caseFile.remove(owner, cnr);
  // Their notes on it go with it.
  await caseDiary.removeCase(owner, cnr);
  return Response.json({ ok: true });
});
