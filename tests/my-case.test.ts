// The case as the person knows it: their updates count (the newest
// information wins), dates move either way, a case can be decided or
// reopened, cases the court records don't have can be added, reminders
// follow all of it, and the general-advice note sits under the reply.
// No paid service is called: every key is blank.

import crypto from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as diaryPost, PATCH as diaryPatch } from "@/app/api/v1/cases/[cnr]/diary/route";
import { POST as minePost } from "@/app/api/v1/cases/mine/route";
import { MORE } from "@/core/diary/words-more";
import { guidanceNote, splitNote } from "@/core/i18n/guidance-note";
import { shortDate, todayIst } from "@/core/speech/format";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { caseFile } from "@/platform/repositories/case-file";
import { outbox } from "@/platform/repositories/outbox";
import type { CaseCard } from "@/services/case-card";
import { addUpdate, registerCase } from "@/services/case-updates";
import { myCase } from "@/services/my-case";
import { outboxService } from "@/services/outbox-service";
import { telegramBody } from "@/services/telegram-service";
import { mergeDraft, runTurn, type TurnResult } from "@/services/turn-service";
import { whatsappBody } from "@/services/twilio-glue";
import { signedIn } from "./support/sign-in";

const LUCKNOW = "UPLK020034562023";
const inDays = (n: number) => new Date(Date.parse(`${todayIst()}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const sid = () => `web${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
/** A new signed-in account: the web routes read who it is from the cookie. */
const person = () => signedIn(`p${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`);

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_|^CLOUDFLARE_|^FIRECRAWL_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
});

async function chat(s: string, text: string) {
  return runTurn({ sessionId: s, channel: "web", text, source: "typed", lang: "en" });
}
async function onLucknow(s: string) {
  await runTurn({ sessionId: s, channel: "web", action: "open_case", cnr: LUCKNOW, lang: "en" });
}

describe("telling Tareekh the case was decided", () => {
  it("the chat from the screenshot: 'we won', then 'no next date', then yes", async () => {
    const s = sid();
    await onLucknow(s);
    const ask = await chat(s, "Can you update this case , judge passed the judgement in our favour and we won the case.");
    expect(ask.kind).toBe("diary_confirm");
    expect(ask.text).toContain("decided in your favour");
    // The second message adds to the same update; the case is still decided.
    const more = await chat(s, "there is no next date");
    expect(more.kind).toBe("diary_confirm");
    expect(more.text).toContain("decided in your favour");

    const saved = await chat(s, "yes");
    expect(saved.kind).toBe("diary_saved");
    expect(saved.text).toContain(MORE.en.savedDecided);
    expect(saved.card?.next).toBeUndefined();
    expect(saved.card?.disposed).toMatchObject({ nature: "won", byYou: true });
    // The court record still has its date: named once, plainly.
    expect(saved.text).toContain(MORE.en.courtShows(shortDate(inDays(23), "en")));
    expect(saved.text).not.toMatch(/told/i);

    const q = await chat(s, "when is my next date?");
    expect(q.card?.disposed?.nature).toBe("won");
    expect(q.card?.next).toBeUndefined();
  });

  it("advice for a decided case is about the judgment and an appeal, not hearings", async () => {
    const { composeAdvice } = await import("@/core/grounding/templates");
    const owner = sid();
    const { mc } = await addUpdate(owner, LUCKNOW, { happenedOn: todayIst(), outcome: "lost", stage: "judgment" }, "typed");
    const text = composeAdvice(mc!.record, "en");
    expect(text).toContain("certified copy");
    expect(text).not.toMatch(/every hearing/i);
  });

  it("a new date after that reopens the case", async () => {
    const owner = sid();
    await addUpdate(owner, LUCKNOW, { happenedOn: todayIst(), outcome: "won", stage: "judgment" }, "typed");
    expect((await myCase(owner, LUCKNOW))?.record.status.disposed).toBe(true);
    const { mc } = await addUpdate(owner, LUCKNOW, { happenedOn: todayIst(), nextDate: inDays(30) }, "typed");
    expect(mc?.record.status.disposed).toBe(false);
    expect(mc?.record.nextHearing?.date).toBe(inDays(30));
  });
});

describe("moving a date either way", () => {
  it("an earlier date than the court's is used, with the court's named beside it", async () => {
    const owner = sid();
    await caseFile.record(owner, { cnr: LUCKNOW, title: "Rekha Verma vs United India Insurance", nextDate: inDays(23) });
    const { mc } = await addUpdate(owner, LUCKNOW, { happenedOn: todayIst(), nextDate: inDays(5) }, "typed");
    expect(mc?.record.nextHearing?.date).toBe(inDays(5));
    expect(mc?.view.conflict).toEqual({ court: inDays(23), you: inDays(5) });
    // My cases shows the date the person is going by.
    expect((await caseFile.get(owner, LUCKNOW))?.nextDate).toBe(inDays(5));
    const t = await runTurn({ sessionId: owner, channel: "web", cnr: LUCKNOW, text: "when is the next date?", source: "typed", lang: "en" });
    expect(t.text).toContain(shortDate(inDays(5), "en"));
    expect(t.text).toContain(MORE.en.courtShows(shortDate(inDays(23), "en")));
    expect(t.card?.next?.date).toBe(inDays(5));
  });

  it("removing the update brings the court's date back", async () => {
    const owner = sid();
    const { entry } = await addUpdate(owner, LUCKNOW, { happenedOn: todayIst(), nextDate: inDays(40) }, "typed");
    const { removeUpdate } = await import("@/services/case-updates");
    const mc = await removeUpdate(owner, entry.id);
    expect(mc?.record.nextHearing?.date).toBe(inDays(23));
    expect(await removeUpdate("someone-else", entry.id)).toBeUndefined();
  });
});

describe("reminders follow the person's case", () => {
  it("a number typed on the web never follows the typist's dates, nor takes over someone's reminders", async () => {
    const { subscriptions } = await import("@/platform/repositories/outbox");
    const phone = "+919800000004";
    const pending = async () => (await outbox.list({ status: "pending" })).filter((i) => i.kind === "reminder" && i.contact === phone);
    // Someone else puts a wrong date on the case, then types this number on the web.
    const stranger = sid();
    const theirs = (await addUpdate(stranger, LUCKNOW, { happenedOn: todayIst(), nextDate: inDays(3) }, "typed")).mc!;
    const first = await outboxService.subscribe(theirs.base, phone, "whatsapp", "en", "self", { ownerId: stranger });
    expect(first.subscription.ownerId).toBeUndefined();
    expect(first.record.nextHearing?.date).toBe(inDays(23));
    // Only the whole number counts: same last ten digits, another country.
    const { ownsContact } = await import("@/core/session-ids");
    expect(ownsContact("wa-19800000004", phone)).toBe(false);
    expect(ownsContact("wa-919800000004", phone)).toBe(true);
    expect((await pending()).every((i) => i.dedupeKey?.endsWith(inDays(23)))).toBe(true);
    // The number's own WhatsApp chat signs up: now it follows that person's updates.
    const own = "wa-919800000004";
    await addUpdate(own, LUCKNOW, { happenedOn: todayIst(), nextDate: inDays(30) }, "said");
    await outboxService.subscribe(theirs.base, phone, "whatsapp", "en", "self", { ownerId: own });
    // A stranger typing it again changes neither the owner nor the dates.
    await outboxService.subscribe(theirs.base, phone, "whatsapp", "en", "self", { ownerId: stranger });
    expect((await subscriptions.find(LUCKNOW, phone))?.ownerId).toBe(own);
    // The stranger isn't shown the owner's private date either.
    const again = await outboxService.subscribe(theirs.base, phone, "whatsapp", "en", "self", { ownerId: stranger });
    expect(again.record.nextHearing?.date).toBe(inDays(23));
    const after = await pending();
    expect(after).not.toHaveLength(0);
    expect(after.every((i) => i.dedupeKey?.endsWith(inDays(30)))).toBe(true);
  });

  it("re-planned for their new date, and stopped when it is decided", async () => {
    const owner = "wa-919800000002";
    const phone = "+919800000002";
    const mc = await myCase(owner, LUCKNOW);
    await outboxService.subscribe(mc!.base, phone, "whatsapp", "en", "self", { ownerId: owner });
    const pending = async () => (await outbox.list({ status: "pending" })).filter((i) => i.kind === "reminder" && i.contact === phone);
    expect((await pending()).every((i) => i.dedupeKey?.endsWith(inDays(23)))).toBe(true);
    expect(await pending()).not.toHaveLength(0);

    await addUpdate(owner, LUCKNOW, { happenedOn: todayIst(), nextDate: inDays(9) }, "typed");
    const moved = await pending();
    expect(moved).not.toHaveLength(0);
    expect(moved.every((i) => i.dedupeKey?.endsWith(inDays(9)))).toBe(true);

    await addUpdate(owner, LUCKNOW, { happenedOn: todayIst(), outcome: "settled", stage: "judgment" }, "typed");
    expect(await pending()).toHaveLength(0);
  });
});

describe("adding a case of one's own", () => {
  it("not in the court records: kept for its owner only, and opens in the chat", async () => {
    const owner = sid();
    const added = await registerCase(owner, { petitioner: "Asha Rani", respondent: "Mohan Lal", court: "Civil Court, Gaya", nextDate: inDays(12), family: "civil" }, "typed");
    expect(added).toMatchObject({ inCourtRecords: false, title: "Asha Rani vs Mohan Lal" });
    expect(added!.cnr).toMatch(/^PAPER-[A-F0-9]{10}$/);
    const mc = await myCase(owner, added!.cnr);
    expect(mc?.own).toBe("typed");
    expect(mc?.record.nextHearing?.date).toBe(inDays(12));
    expect(await myCase("someone-else", added!.cnr)).toBeNull();

    const t = await runTurn({ sessionId: owner, channel: "web", cnr: added!.cnr, text: "when is the next date?", source: "typed", lang: "en" });
    expect(t.card?.cnr).toBe(added!.cnr);
    expect(t.text).toContain(shortDate(inDays(12), "en"));
  });

  it("a CNR the court records have links to that case, with the paper's date", async () => {
    const owner = sid();
    const added = await registerCase(owner, { cnr: LUCKNOW, nextDate: inDays(40) }, "paper");
    expect(added).toMatchObject({ cnr: LUCKNOW, inCourtRecords: true });
    expect((await myCase(owner, LUCKNOW))?.record.nextHearing?.date).toBe(inDays(40));
  });

  it("its id survives the clean-up every route does", async () => {
    const { isCaseId, normalizeCnr } = await import("@/core/cnr/cnr");
    expect(normalizeCnr("paper-fa98cce886")).toBe("PAPER-FA98CCE886");
    expect(isCaseId(normalizeCnr("PAPER-FA98CCE886"))).toBe(true);
    expect(normalizeCnr("uplk-0200-3456-2023")).toBe(LUCKNOW);
  });

  it("its reminders never go to a number typed on the web", async () => {
    const { POST: subscribe } = await import("@/app/api/v1/cases/[cnr]/subscribe/route");
    const { owner, cookie } = await person();
    const added = await registerCase(owner, { petitioner: "Asha Rani", respondent: "Mohan Lal", nextDate: inDays(12) }, "typed");
    const res = await subscribe(new Request(`http://localhost/api/v1/cases/${added!.cnr}/subscribe`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ phone: "9800000003", lang: "en" }) }), { params: Promise.resolve({ cnr: added!.cnr }) });
    expect(res.status).toBe(400);
    expect(await outbox.list({})).toEqual([]);
  });

  it("too little to know it by: nothing is kept", async () => {
    expect(await registerCase(sid(), { petitioner: "Asha Rani" }, "typed")).toBeNull();
  });
});

describe("the web routes", () => {
  const call = (handler: typeof diaryPost, method: string, cookie: string, body: unknown) =>
    handler(new Request(`http://localhost/api/v1/cases/${LUCKNOW}/diary?lang=en`, { method, headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) }), {
      params: Promise.resolve({ cnr: LUCKNOW }),
    });

  it("saves 'decided' and 'no next date', and changes an update", async () => {
    const s = (await person()).cookie;
    const decided = await call(diaryPost, "POST", s, { entry: { happenedOn: todayIst(), outcome: "won" } });
    expect(decided.status).toBe(200);
    const c1 = ((await decided.json()) as { card: CaseCard }).card;
    expect(c1.disposed).toMatchObject({ nature: "won" });
    expect(c1.next).toBeUndefined();

    const id = c1.diary[0].id;
    const changed = await call(diaryPatch, "PATCH", s, { id, entry: { happenedOn: todayIst(), noNext: true } });
    expect(changed.status).toBe(200);
    const c2 = ((await changed.json()) as { card: CaseCard }).card;
    expect(c2.disposed).toBeUndefined();
    expect(c2.next).toBeUndefined();
    expect(c2.diary).toHaveLength(1);

    // Someone else's update can't be changed.
    expect((await call(diaryPatch, "PATCH", (await person()).cookie, { id, entry: { happenedOn: todayIst(), nextDate: inDays(3) } })).status).toBe(404);
    // Nobody signed in: refused.
    expect((await call(diaryPost, "POST", "", { entry: { happenedOn: todayIst(), outcome: "won" } })).status).toBe(401);
  });

  it("adds a typed case to My cases", async () => {
    const { cookie } = await person();
    const post = (body: unknown) => minePost(new Request("http://localhost/api/v1/cases/mine", { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) }), {});
    const ok = await post({ case: { petitioner: "Asha Rani", respondent: "Mohan Lal", nextDate: inDays(12) } });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { cnr: string }).cnr).toMatch(/^PAPER-/);
    expect((await post({ case: { petitioner: "Asha Rani" } })).status).toBe(400);
  });
});

describe("one update over two messages", () => {
  const day = "2026-12-11";
  it("adds what the second message says", () => {
    expect(mergeDraft({ happenedOn: day, stage: "evidence" }, { happenedOn: day, nextDate: "2027-01-15" })).toEqual({ happenedOn: day, stage: "evidence", nextDate: "2027-01-15" });
  });
  it("'no next date' after a decision keeps the decision; a new date reopens it", () => {
    expect(mergeDraft({ happenedOn: day, outcome: "won", stage: "judgment" }, { happenedOn: day, noNext: true })).toEqual({ happenedOn: day, outcome: "won", stage: "judgment" });
    expect(mergeDraft({ happenedOn: day, outcome: "won", stage: "judgment" }, { happenedOn: day, nextDate: "2027-01-15" })).toEqual({ happenedOn: day, nextDate: "2027-01-15" });
  });
});

describe("the general-advice note", () => {
  it("comes out of the reply, to sit under it", () => {
    expect(splitNote(`Keep every paper. ${guidanceNote("en")}`)).toEqual({ text: "Keep every paper.", note: guidanceNote("en").slice(1, -1) });
    expect(splitNote("No note here.")).toEqual({ text: "No note here." });
  });

  it("goes last, set apart, on Telegram and WhatsApp", () => {
    const r = { kind: "advice", lang: "en", text: "Keep every paper.", footnote: "General advice.", speech: { engine: "browser" }, expectsReply: false, meta: { understoodBy: "rules", providers: {}, timings: {} } } as unknown as TurnResult;
    expect(telegramBody(r).endsWith("* General advice.")).toBe(true);
    expect(whatsappBody(r).endsWith("_* General advice._")).toBe(true);
  });
});
