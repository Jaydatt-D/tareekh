// POST /api/v1/turn — one conversation turn from the web app.
// multipart/form-data: sessionId, and one of text | audio | image | action,
// plus optional lang (picked by the person), choice, source.
//
// With "Accept: application/x-ndjson" a long reply is voiced in two parts: the
// first line is the turn with its first sentence ready to play, the second is
// {"restUrl"} once the rest is ready (null: use the browser's voice).

import { requireOwner } from "@/services/accounts";
import { after } from "next/server";
import { z } from "zod";
import { AppError } from "@/platform/errors";
import { route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { LANG_CODES } from "@/core/domain/types";
import { speech } from "@/adapters";
import { inlineAudio } from "@/services/inline-audio";
import { outboxService } from "@/services/outbox-service";
import { runTurn } from "@/services/turn-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Fields = z.object({
  // Sent by older pages; the conversation is the signed-in account's, whatever this says.
  sessionId: z.string().max(64).optional(),
  text: z.string().max(1000).optional(),
  lang: z.enum(LANG_CODES).optional(),
  action: z.enum(["yes", "no", "remind", "legal_help", "choose", "reset", "assist", "sample_order", "open_case"]).optional(),
  // A CNR, or a case kept from a paper or a description (PAPER-…).
  choice: z.string().regex(/^(?:[A-Z]{4}\d{12}|PAPER-[A-F0-9]{10})$/).optional(),
  source: z.enum(["browser", "typed", "sample"]).optional(),
  // The case this chat is about (16-character CNR), and whether it is a new chat.
  // A CNR, or a case the person added themselves (PAPER-…).
  cnr: z.string().regex(/^(?:[A-Z]{4}\d{12}|PAPER-[A-F0-9]{10})$/).optional(),
  fresh: z.literal("1").optional(),
  // The mic opened by itself (after a question): a turn of only noise comes back silent.
  auto: z.literal("1").optional(),
  // The browser recognizer's confidence in a spoken text (0–1).
  confidence: z.coerce.number().min(0).max(1).optional(),
}).refine((f) => f.action !== "open_case" || f.cnr, "open_case needs a cnr");

const AUDIO_MAX = 3 * 1024 * 1024;
const IMAGE_MAX = 8 * 1024 * 1024;

export const POST = route("turn", async (req, _ctx, { requestId }) => {
  enforce(`turn-ip:${clientIp(req)}`, LIMITS.turnPerIp);
  // Whose conversation: the signed-in account, from its session cookie.
  const owner = await requireOwner(req);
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
    cnr: get("cnr"),
    fresh: get("fresh"),
    auto: get("auto"),
    confidence: get("confidence"),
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

  const streamed = req.headers.get("accept")?.includes("application/x-ndjson") ?? false;
  const result = await runTurn({
    speakInParts: streamed,
    clientKey: clientIp(req),
    sessionId: owner,
    channel: "web",
    text: parsed.data.text,
    audio: audioInput,
    image: imageInput,
    action: parsed.data.action,
    choice: parsed.data.choice,
    lang: parsed.data.lang,
    source: parsed.data.source,
    cnr: parsed.data.cnr,
    fresh: parsed.data.fresh === "1",
    auto: parsed.data.auto === "1",
    confidence: parsed.data.confidence,
    requestId,
  });
  // A reminder set close to the hearing is already due: send it after replying.
  if (result.reminder) after(() => outboxService.dispatchDue().catch(() => undefined));
  // The browser gets its speech inside the reply; see inline-audio.ts.
  if (result.speech.url) result.speech.url = await inlineAudio(result.speech.url);
  const rest = result.speech.restText;
  if (!streamed) return Response.json(result);
  const line = (value: unknown) => new TextEncoder().encode(`${JSON.stringify(value)}\n`);
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(line(result));
      try {
        if (rest) {
          const audio = await speech.synthesize(rest, result.lang).catch(() => null);
          controller.enqueue(line({ restUrl: (await inlineAudio(audio?.url)) ?? null }));
        }
        controller.close();
      } catch {
        // The person moved on and the connection is closed.
      }
    },
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
});
