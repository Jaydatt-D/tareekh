// One turn of the web conversation. The browser sends 16 kHz mono WAV
// (recorded and resampled on the device), a transcript from the browser's
// own speech recognition when no speech key is set, a photo, or a button tap.

import { NextResponse } from "next/server";
import { isLang, type Lang } from "@/lib/i18n/languages";
import { spokenTurn } from "@/server/conversation/respond";
import { sttAvailable, transcribe } from "@/server/speech/stt";
import { wavHasAudio } from "@/server/speech/audio";
import type { TurnInput } from "@/server/conversation/conversation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIONS = ["yes", "no", "remind", "legal_help", "choose", "reset"] as const;
const MAX_UPLOAD = 10 * 1024 * 1024;

export async function POST(req: Request) {
  const started = Date.now();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  }

  const sessionId = String(form.get("sessionId") ?? "");
  if (!/^[A-Za-z0-9-]{8,64}$/.test(sessionId)) {
    return NextResponse.json({ error: "Missing or invalid sessionId" }, { status: 400 });
  }
  const pinned = form.get("lang");
  const pinnedLang: Lang | undefined = isLang(pinned) ? pinned : undefined;

  const input: TurnInput = { langHint: pinnedLang };
  const timings: Record<string, number> = {};
  let transcript: string | undefined;
  let sttEngine: string | undefined;

  const action = form.get("action");
  const audio = form.get("audio");
  const image = form.get("image");
  const text = form.get("text");

  if (typeof action === "string" && (ACTIONS as readonly string[]).includes(action)) {
    input.action = action as TurnInput["action"];
    const choice = form.get("choice");
    if (typeof choice === "string") input.choice = choice;
  } else if (audio instanceof Blob) {
    if (!sttAvailable()) {
      return NextResponse.json({ error: "stt_key_not_set", message: "Speech-to-text key not set (WISPR_API_KEY or ELEVENLABS_API_KEY)" }, { status: 503 });
    }
    if (audio.size > MAX_UPLOAD) return NextResponse.json({ error: "Audio too large" }, { status: 413 });
    const wav = Buffer.from(await audio.arrayBuffer());
    const t = Date.now();
    const stt = wavHasAudio(wav) ? await transcribe({ wav16k: wav, lang: pinnedLang }) : null;
    timings.sttMs = Date.now() - t;
    transcript = stt?.text ?? "";
    sttEngine = stt?.engine;
    input.text = transcript;
    if (!pinnedLang && stt?.lang) input.langHint = stt.lang;
  } else if (image instanceof Blob) {
    if (image.size > MAX_UPLOAD) return NextResponse.json({ error: "Photo too large" }, { status: 413 });
    input.image = { data: Buffer.from(await image.arrayBuffer()), mediaType: image.type || "image/jpeg" };
  } else if (typeof text === "string") {
    // Transcript from the browser's speech recognition, or a demo utterance.
    transcript = text.slice(0, 1000);
    sttEngine = String(form.get("source") ?? "browser");
    input.text = transcript;
  } else {
    return NextResponse.json({ error: "Send audio, text, image or action" }, { status: 400 });
  }

  try {
    const turn = await spokenTurn(sessionId, "web", input, undefined, timings);
    timings.totalMs = Date.now() - started;
    console.log(`[turn] ${sessionId.slice(0, 8)} ${turn.result.kind} lang=${turn.result.lang} stt=${sttEngine ?? "-"} ${JSON.stringify(timings)}`);
    return NextResponse.json({ ...turn, transcript, sttEngine, timings });
  } catch (err) {
    console.error("[turn] failed:", err);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
