// GET /api/v1/offline-pack?lang=hi — today's answers for the sample
// conversations and the sample order, kept by the browser for when the network
// fails. Made once a day per language on each server; no speech, no model calls.

import { route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { isLang } from "@/core/i18n/languages";
import { offlinePack } from "@/services/offline-pack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route("offline-pack", async (req) => {
  enforce(`offline-pack-ip:${clientIp(req)}`, LIMITS.offlinePackPerIp);
  const lang = new URL(req.url).searchParams.get("lang");
  const pack = await offlinePack(isLang(lang) ? lang : "hi");
  return Response.json(pack, { headers: { "Cache-Control": "private, max-age=600" } });
});
