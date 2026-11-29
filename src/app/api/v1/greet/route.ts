import { route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { isLang } from "@/core/i18n/languages";
import { greeting } from "@/services/turn-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route("greet", async (req) => {
  // The greeting is spoken by a paid voice service when one is configured.
  enforce(`greet-ip:${clientIp(req)}`, LIMITS.turnPerIp);
  const lang = new URL(req.url).searchParams.get("lang");
  return Response.json(await greeting(isLang(lang) ? lang : "hi"));
});
