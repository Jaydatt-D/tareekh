// POST /api/v1/cases/{cnr}/subscribe { phone, channel, lang, relation } —
// reminders for a case, from the web app's "Remind me" form. relation =
// "family" signs up a family member (a son for his father's case).

import { after } from "next/server";
import { z } from "zod";
import { AppError } from "@/platform/errors";
import { readJson, route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { LANG_CODES } from "@/core/domain/types";
import { isValidCnr, normalizeCnr, phoneFromSpeech } from "@/core/cnr/cnr";
import { shortDate } from "@/core/speech/format";
import { phraseLang } from "@/core/i18n/languages";
import { phrases } from "@/core/i18n/phrases";
import { caseService } from "@/services/case-service";
import { outboxService } from "@/services/outbox-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  phone: z.string().min(10).max(20),
  channel: z.enum(["whatsapp", "call"]).default("whatsapp"),
  lang: z.enum(LANG_CODES).default("hi"),
  relation: z.enum(["self", "family"]).default("self"),
});

export const POST = route<{ params: Promise<{ cnr: string }> }>("subscribe", async (req, ctx) => {
  enforce(`sub:${clientIp(req)}`, LIMITS.turnPerIp);
  const cnr = normalizeCnr((await ctx.params).cnr);
  if (!isValidCnr(cnr)) throw new AppError("INVALID_INPUT", "That is not a valid CNR.");
  const body = await readJson(req, (v) => Body.parse(v));
  const phone = phoneFromSpeech(body.phone);
  if (!phone) throw new AppError("INVALID_INPUT", "Please enter a 10-digit Indian mobile number.");
  // Limit how often one number can be signed up, so the form cannot be used
  // to flood someone with reminders. (Next step: confirm the number by OTP.)
  enforce(`sub-phone:${phone}`, { capacity: 3, perMinute: 3 / 60 });
  enforce(`sub-case:${cnr}:${clientIp(req)}`, { capacity: 10, perMinute: 10 / 60 });
  const res = await caseService.get(cnr, { track: true });
  if (!res) throw new AppError("CASE_NOT_FOUND");
  const { reminder } = await outboxService.subscribe(res.record, phone, body.channel, body.lang, body.relation);
  if (reminder) after(() => outboxService.sendDueFor(phone).catch(() => undefined));
  const next = res.record.nextHearing;
  const p = phrases(body.lang);
  return Response.json({
    ok: true,
    message: next && !res.record.status.disposed ? (body.relation === "family" ? p.familySet : p.remindSet)(shortDate(next.date, phraseLang(body.lang))) : p.remindNoDate,
    reminder: reminder ? { sendAt: reminder.scheduledFor, channel: reminder.channel, status: reminder.status } : null,
  });
});
