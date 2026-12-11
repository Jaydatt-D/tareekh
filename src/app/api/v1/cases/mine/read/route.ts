// POST multipart { image } (session in X-Session-Id): reads a photo of a
// court paper into the "Add my case" form. Nothing is saved: the person
// checks the fields and adds the case themselves. Same reader and limits as
// a photo sent in the chat.

import { isWebSessionId } from "@/core/session-ids";
import { AppError } from "@/platform/errors";
import { route } from "@/platform/http";
import { clientIp } from "@/platform/rate-limit";
import { readPhoto } from "@/services/photo-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IMAGE_MAX = 8 * 1024 * 1024;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const POST = route("cases-mine-read", async (req) => {
  const sessionId = req.headers.get("x-session-id");
  if (!isWebSessionId(sessionId)) return Response.json({ error: "A valid sessionId is needed" }, { status: 400 });
  const form = await req.formData().catch(() => null);
  const image = form?.get("image");
  if (!(image instanceof Blob) || image.size === 0) throw new AppError("INVALID_INPUT", "A photo is needed.");
  if (image.size > IMAGE_MAX) throw new AppError("PAYLOAD_TOO_LARGE", "Photo is too large. Please send a smaller photo.");
  if (!image.type.startsWith("image/")) throw new AppError("UNSUPPORTED_MEDIA");
  const res = await readPhoto({ data: Buffer.from(await image.arrayBuffer()), mediaType: image.type }, { session: sessionId, client: clientIp(req) });
  if (res && "limited" in res) return Response.json({ error: "Too many photos for now. Please type the details." }, { status: 429 });
  const r = res?.reading;
  if (!r?.legible) return Response.json({ read: false });
  return Response.json({
    read: true,
    fields: {
      cnr: r.cnr,
      petitioner: r.petitioner,
      respondent: r.respondent,
      court: r.court,
      district: r.district,
      ...(r.nextDate && ISO.test(r.nextDate) ? { nextDate: r.nextDate } : {}),
    },
    // Two reads of the paper agreed on it (a date or CNR to check otherwise).
    sure: r.check === "agreed",
  });
});
