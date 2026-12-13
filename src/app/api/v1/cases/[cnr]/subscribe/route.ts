// POST /api/v1/cases/{cnr}/subscribe { lang } — "Remind me on Telegram" on
// the case page. Reminders go to the signed-in account's own linked Telegram
// chat; no number is ever typed, and no other chat can be named.

import { after } from "next/server";
import { z } from "zod";
import { AppError } from "@/platform/errors";
import { readJson, route } from "@/platform/http";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";
import { LANG_CODES } from "@/core/domain/types";
import { isCaseId, normalizeCnr } from "@/core/cnr/cnr";
import { shortDate } from "@/core/speech/format";
import { phraseLang } from "@/core/i18n/languages";
import { phrases } from "@/core/i18n/phrases";
import { myCase } from "@/services/my-case";
import { outboxService } from "@/services/outbox-service";
import { requireOwner, telegramContactOf } from "@/services/accounts";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  lang: z.enum(LANG_CODES).default("hi"),
});

export const POST = route<{ params: Promise<{ cnr: string }> }>("subscribe", async (req, ctx) => {
  enforce(`sub:${clientIp(req)}`, LIMITS.turnPerIp);
  const owner = await requireOwner(req);
  const cnr = normalizeCnr((await ctx.params).cnr);
  if (!isCaseId(cnr)) throw new AppError("INVALID_INPUT", "That is not a valid CNR.");
  const body = await readJson(req, (v) => Body.parse(v ?? {}));
  // The account's own chat, as the server has it: never one named by the browser.
  const contact = await telegramContactOf(owner);
  if (!contact) throw new AppError("INVALID_INPUT", "Link this app to Telegram first.");
  enforce(`sub-case:${cnr}:${owner}`, { capacity: 10, perMinute: 10 / 60 });
  const res = await myCase(owner, cnr, { track: true });
  if (!res) throw new AppError("CASE_NOT_FOUND");
  const { reminder, record } = await outboxService.subscribe(res.base, contact, "telegram", body.lang, "self", { ownerId: owner });
  if (reminder) after(() => outboxService.sendDueFor(contact).catch(() => undefined));
  const next = record.status.disposed ? undefined : record.nextHearing;
  const p = phrases(body.lang);
  return Response.json({
    ok: true,
    message: next ? p.remindSet(shortDate(next.date, phraseLang(body.lang))) : p.remindNoDate,
    reminder: reminder ? { sendAt: reminder.scheduledFor, channel: reminder.channel, status: reminder.status } : null,
  });
});
