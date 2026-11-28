import { NextResponse } from "next/server";
import { keyStatus } from "@/lib/config";
import { hasFfmpeg } from "@/server/speech/audio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ keys: keyStatus(), ffmpeg: hasFfmpeg() });
}
