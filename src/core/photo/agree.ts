// Two independent reads of the same photo, compared on what Tareekh would
// say from them. A model can misread "Rs. 500" as "Rs. 5,000" or drop a word
// ("maintain quo"); two reads rarely make the same slip. Where they differ,
// Tareekh does not guess: it asks for a clearer photo.

import type { NoticeReading } from "@/ports";
import { readOrder } from "@/core/orders/reader";

const DATE = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/g;

function datesIn(text = ""): string[] {
  return [...text.matchAll(DATE)].map((m) => `${+m[1]}.${+m[2]}.${m[3].slice(-2)}`).sort();
}

function pointsIn(text = ""): string[] {
  return readOrder(text)
    .map((p) => [p.kind, p.amount?.replace(/\D/g, ""), p.percent, p.payee].filter(Boolean).join(":"))
    .sort();
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** What two reads of one photo disagree on, among the things Tareekh would say. */
export function disagreements(a: NoticeReading, b: NoticeReading): string[] {
  const out: string[] = [];
  if (a.legible !== b.legible) out.push("legible");
  if ((a.kind === "order") !== (b.kind === "order")) out.push("kind");
  if ((a.cnr ?? "") !== (b.cnr ?? "") && a.cnr && b.cnr) out.push("cnr");
  if (a.nextDate && b.nextDate && a.nextDate !== b.nextDate) out.push("next_date");
  if (a.kind === "order" && b.kind === "order") {
    if (!same(pointsIn(a.orderText), pointsIn(b.orderText))) out.push("order_points");
    if (!same(datesIn(a.orderText), datesIn(b.orderText))) out.push("order_dates");
  }
  return out;
}
