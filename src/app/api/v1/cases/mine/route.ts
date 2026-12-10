// This person's case file: every case they looked up, newest first.

import { isWebSessionId } from "@/core/session-ids";
import { route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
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
