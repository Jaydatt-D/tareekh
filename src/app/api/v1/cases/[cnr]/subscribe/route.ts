// POST /api/v1/cases/{cnr}/subscribe { phone, channel, lang, relation } —
// or { sessionId, channel: "telegram" } for a browser linked to Telegram:
// the reminder goes to that chat, so no number is typed.
// reminders for a case, from the web app's "Remind me" form. relation =
// "family" signs up a family member (a son for his father's case).

import { after } from "next/server";
import { z } from "zod";
import { AppError } from "@/platform/errors";
import { readJson, route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { LANG_CODES } from "@/core/domain/types";
import { isCaseId, normalizeCnr, phoneFromSpeech } from "@/core/cnr/cnr";
import { shortDate } from "@/core/speech/format";
import { phraseLang } from "@/core/i18n/languages";
import { phrases } from "@/core/i18n/phrases";
import { MORE } from "@/core/diary/words-more";
import { myCase } from "@/services/my-case";
import { outboxService } from "@/services/outbox-service";
import { isWebSessionId, ownsContact } from "@/core/session-ids";
import { links } from "@/platform/repositories/links";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  phone: z.string().min(10).max(20).optional(),
  sessionId: z.string().refine(isWebSessionId).optional(),
  channel: z.enum(["whatsapp", "call", "telegram"]).default("whatsapp"),
  lang: z.enum(LANG_CODES).default("hi"),
  relation: z.enum(["self", "family"]).default("self"),
});

export const POST = route<{ params: Promise<{ cnr: string }> }>("subscribe", async (req, ctx) => {
  enforce(`sub:${clientIp(req)}`, LIMITS.turnPerIp);
  const cnr = normalizeCnr((await ctx.params).cnr);
  if (!isCaseId(cnr)) throw new AppError("INVALID_INPUT", "That is not a valid CNR.");
  const body = await readJson(req, (v) => Body.parse(v));
  let phone: string | null | undefined;
  if (body.channel === "telegram") {
    // The chat this browser is linked to, never a chat named by the browser.
    const conv = body.sessionId ? await links.conversationFor(body.sessionId) : undefined;
    phone = conv && conv !== body.sessionId && conv.startsWith("tg-") ? `tg:${conv.slice(3)}` : null;
    if (!phone) throw new AppError("INVALID_INPUT", "Link this app to Telegram first.");
  } else {
    phone = phoneFromSpeech(body.phone ?? "");
    if (!phone) throw new AppError("INVALID_INPUT", "Please enter a 10-digit Indian mobile number.");
  }
  // Limit how often one number can be signed up, so the form cannot be used
  // to flood someone with reminders. (Next step: confirm the number by OTP.)
  enforce(`sub-phone:${phone}`, { capacity: 3, perMinute: 3 / 60 });
  enforce(`sub-case:${cnr}:${clientIp(req)}`, { capacity: 10, perMinute: 10 / 60 });
  // Whose reminder it is (X-Session-Id). It follows their own updates only
  // when the number is provably theirs (their linked chat); a typed number
  // follows the court record.
  const sid = req.headers.get("x-session-id") ?? body.sessionId;
  const owner = isWebSessionId(sid) ? await links.conversationFor(sid) : undefined;
  const res = await myCase(owner, cnr, { track: true });
  if (!res) throw new AppError("CASE_NOT_FOUND");
  // A case someone added carries their own words (names, court): its
  // reminders go only to their linked chat, never to a number typed here.
  // That chat must be the case owner's own: the owner is the linked chat itself (tg-<id>).
  if (res.own && !ownsContact(owner, phone)) throw new AppError("INVALID_INPUT", MORE[body.lang].ownRemind);
  const { reminder, record } = await outboxService.subscribe(res.base, phone, body.channel, body.lang, body.relation, { ownerId: owner });
  if (reminder) after(() => outboxService.sendDueFor(phone).catch(() => undefined));
  const next = record.status.disposed ? undefined : record.nextHearing;
  const p = phrases(body.lang);
  return Response.json({
    ok: true,
    message: next ? (body.relation === "family" ? p.familySet : p.remindSet)(shortDate(next.date, phraseLang(body.lang))) : p.remindNoDate,
    reminder: reminder ? { sendAt: reminder.scheduledFor, channel: reminder.channel, status: reminder.status } : null,
  });
});
