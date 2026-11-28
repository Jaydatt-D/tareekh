import { NextResponse } from "next/server";
import { isLang, phrases } from "@/lib/i18n/languages";
import { synthesize } from "@/server/speech/tts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("lang");
  const lang = isLang(raw) ? raw : "hi";
  const text = phrases(lang).greet;
  const audio = await synthesize(text, lang);
  return NextResponse.json({ lang, text, audioUrl: audio?.url });
}
