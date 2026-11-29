import { route } from "@/platform/http";
import { isLang } from "@/core/i18n/languages";
import { greeting } from "@/services/turn-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route("greet", async (req) => {
  const lang = new URL(req.url).searchParams.get("lang");
  return Response.json(await greeting(isLang(lang) ? lang : "hi"));
});
