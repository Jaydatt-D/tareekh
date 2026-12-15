// Reading a photographed court paper, carefully with the free models' small
// daily allowance:
//   - a photo already read is answered from its saved reading;
//   - each person (and each network) may send only a few new photos an hour;
//   - the sample order needs no model at all, so it works when every model is down.

import crypto from "node:crypto";
import { llm } from "@/adapters";
import type { NoticeReading } from "@/ports";
import { log } from "@/platform/logger";
import { take, LIMITS } from "@/platform/rate-limit";
import { photoReadings } from "@/platform/repositories/photo-readings";

const logger = log.child("photo");

export type Reading = NoticeReading & { provider?: string };
export type PhotoResult = { reading: Reading } | { limited: true } | null;

/** The sample court order used in demos, as read off a photo of it. */
export const SAMPLE_ORDER: NoticeReading = {
  legible: true,
  kind: "order",
  lang: "en",
  cnr: "BRPT010012342023",
  petitioner: "Ram Prasad",
  respondent: "Shyam Lal",
  district: "Patna",
  orderText:
    "Plaintiff present. Defendant seeks time for filing W.S. and reply to I.A. Time allowed subject to cost of Rs. 500/- to be paid to the plaintiff. Both parties shall maintain status quo over the suit land till the next date.\n\nPut up for W.S.",
};

/** The same photo sent twice at once is read once. */
const reading = new Map<string, Promise<Reading | null>>();

export function photoHash(data: Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

/**
 * `image` undefined: the sample order. `who`: the session, and the network or
 * phone it came from, for the hourly limits.
 */
export async function readPhoto(image: { data: Buffer; mediaType: string } | undefined, who: { session: string; client?: string }): Promise<PhotoResult> {
  if (!image) return { reading: { ...SAMPLE_ORDER, provider: "sample order" } };
  const hash = photoHash(image.data);
  try {
    const saved = await photoReadings.get(hash);
    if (saved) return { reading: { ...saved, provider: "saved reading" } };
  } catch (err) {
    logger.warn("could not look up saved reading", { err });
  }
  const pending = reading.get(hash);
  if (pending) {
    const r = await pending;
    return r ? { reading: r } : null;
  }
  if (!llm.available("photo")) return null;
  if (!take(`photo:${who.session}`, LIMITS.photoPerSession) || (who.client && !take(`photo-client:${who.client}`, LIMITS.photoPerClient))) {
    logger.warn("photo limit reached", { client: Boolean(who.client) });
    return { limited: true };
  }
  const job = llm.readNotice(image).finally(() => reading.delete(hash));
  reading.set(hash, job);
  const r = await job;
  if (!r) return null;
  // Not kept when the two reads differ: a clearer photo, or the same one sent
  // again, is read afresh.
  if (r.check === "disagreed") return { reading: r };
  try {
    const plain: Reading = { ...r };
    delete plain.provider;
    await photoReadings.put(hash, plain);
  } catch (err) {
    logger.warn("could not save reading", { err });
  }
  return { reading: r };
}
