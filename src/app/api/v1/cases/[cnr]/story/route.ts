// What happened in this case, in the signed-in person's own words.
//   PUT { text } → saves it (empty text removes it). Private to them.

import { isCaseId, normalizeCnr } from "@/core/cnr/cnr";
import { requireOwner } from "@/services/accounts";
import { AppError } from "@/platform/errors";
import { route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { caseStories, STORY_MAX } from "@/platform/repositories/case-stories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ cnr: string }> };

export const PUT = route<Ctx>("case-story", async (req, ctx) => {
  const owner = await requireOwner(req);
  enforce(`story:${owner}`, LIMITS.turnPerSession);
  const cnr = normalizeCnr((await ctx.params).cnr);
  if (!isCaseId(cnr)) throw new AppError("INVALID_INPUT", "That is not a valid CNR.");
  const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
  if (!body || typeof body.text !== "string") throw new AppError("INVALID_INPUT", "Expected { text }.");
  if (body.text.length > STORY_MAX * 2) throw new AppError("PAYLOAD_TOO_LARGE");
  await caseStories.set(owner, cnr, body.text);
  return Response.json({ text: (await caseStories.get(owner, cnr)) ?? "" });
});
