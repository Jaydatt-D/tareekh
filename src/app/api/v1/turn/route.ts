// POST /api/v1/turn — one conversation turn from the web app.
// multipart/form-data: sessionId, and one of text | audio | image | action,
// plus optional lang (picked by the person), choice, source.

import { z } from "zod";
import { AppError } from "@/platform/errors";
import { route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { LANG_CODES } from "@/core/domain/types";
import { runTurn } from "@/services/turn-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Fields = z.object({
  sessionId: z.string().regex(/^[A-Za-z0-9-]{8,64}$/, "Invalid sessionId"),
  text: z.string().max(1000).optional(),
  lang: z.enum(LANG_CODES).optional(),
  action: z.enum(["yes", "no", "remind", "legal_help", "choose", "reset", "assist"]).optional(),
  choice: z.string().regex(/^[A-Z]{4}\d{12}$/).optional(),
  source: z.enum(["browser", "typed", "sample"]).optional(),
});

const AUDIO_MAX = 3 * 1024 * 1024;
const IMAGE_MAX = 8 * 1024 * 1024;

export const POST = route("turn", async (req, _ctx, { requestId }) => {
  enforce(`turn-ip:${clientIp(req)}`, LIMITS.turnPerIp);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new AppError("INVALID_INPUT", "Expected multipart form data.");
  }
  const get = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" && v !== "" ? v : undefined;
  };
  const parsed = Fields.safeParse({
    sessionId: get("sessionId"),
    text: get("text"),
    lang: get("lang"),
    action: get("action"),
    choice: get("choice"),
    source: get("source"),
  });
  if (!parsed.success) throw new AppError("INVALID_INPUT", parsed.error.issues[0]?.message);

  const audio = form.get("audio");
  const image = form.get("image");
  let audioInput: { data: Buffer; mimeType: string } | undefined;
  let imageInput: { data: Buffer; mediaType: string } | undefined;

  if (audio instanceof Blob && audio.size > 0) {
    if (audio.size > AUDIO_MAX) throw new AppError("PAYLOAD_TOO_LARGE");
    if (audio.type && !audio.type.startsWith("audio/") && audio.type !== "video/webm") throw new AppError("UNSUPPORTED_MEDIA");
    audioInput = { data: Buffer.from(await audio.arrayBuffer()), mimeType: audio.type || "audio/webm" };
  }
  if (image instanceof Blob && image.size > 0) {
    if (image.size > IMAGE_MAX) throw new AppError("PAYLOAD_TOO_LARGE", "Photo is too large. Please send a smaller photo.");
    if (!image.type.startsWith("image/")) throw new AppError("UNSUPPORTED_MEDIA");
    imageInput = { data: Buffer.from(await image.arrayBuffer()), mediaType: image.type };
  }
  if (!parsed.data.text && !parsed.data.action && !audioInput && !imageInput) {
    throw new AppError("INVALID_INPUT", "Send text, audio, a photo or an action.");
  }

  const result = await runTurn({
    sessionId: parsed.data.sessionId,
    channel: "web",
    text: parsed.data.text,
    audio: audioInput,
    image: imageInput,
    action: parsed.data.action,
    choice: parsed.data.choice,
    lang: parsed.data.lang,
    source: parsed.data.source,
    requestId,
  });
  return Response.json(result);
});
