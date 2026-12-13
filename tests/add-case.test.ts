// Adding a case the court records don't have yet: from a photo of a paper or
// from what the person says. It's saved to their case file, labelled as not
// checked with the court, and the conversation carries on.

import { TALK } from "@/core/i18n/talk-words";
import { PHOTO_WORDS } from "@/core/i18n/photo-words";
import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/adapters";
import { partiesFrom } from "@/core/nlu/parties";
import { phrases } from "@/core/i18n/phrases";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { caseFile } from "@/platform/repositories/case-file";
import { cases } from "@/platform/repositories/cases";
import { outbox } from "@/platform/repositories/outbox";
import { runTurn } from "@/services/turn-service";

const photo = { data: Buffer.from("fake-jpeg"), mediaType: "image/jpeg" };
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
});
afterEach(() => vi.restoreAllMocks());

const sid = () => `web-add-${crypto.randomUUID().slice(0, 12)}`;

function paper(reading: object) {
  vi.spyOn(llm, "available").mockReturnValue(true);
  vi.spyOn(llm, "readNotice").mockResolvedValue({ legible: true, kind: "notice", lang: "en", ...reading } as never);
}

describe("a paper whose case isn't in the records", () => {
  it("is read back, saved from the paper after a yes, and listed in my cases", async () => {
    paper({ petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi", court: "Civil Court, Gaya", district: "Gaya", nextDate: inDays(20) });
    const s = sid();
    const asked = await runTurn({ sessionId: s, channel: "web", image: photo, lang: "en" });
    // Read back and asked first, as when it is said or typed: nothing saved yet.
    expect(asked).toMatchObject({ kind: "keep_offer", text: PHOTO_WORDS.en.keepOffer("Zoya Fernandes vs Iqbal Qureshi, Civil Court, Gaya") });
    expect(await caseFile.list(s)).toEqual([]);
    const r = await runTurn({ sessionId: s, channel: "web", text: "yes", source: "typed", lang: "en" });
    expect(r.text).toContain("Zoya Fernandes vs Iqbal Qureshi");
    expect(r.text).toContain(phrases("en").notCheckedYet);
    const [entry] = await caseFile.list(s);
    expect(entry).toMatchObject({ title: "Zoya Fernandes vs Iqbal Qureshi", court: "Civil Court, Gaya", nextDate: inDays(20), source: "paper" });
    expect(entry.cnr).toMatch(/^PAPER-[A-F0-9]{10}$/);

    const mine = await runTurn({ sessionId: s, channel: "web", text: "my cases", source: "typed", lang: "en" });
    expect(mine.options?.[0].label).toContain("Zoya Fernandes vs Iqbal Qureshi");
    // Now their own case: it opens like any other, with no "told by you" tags.
    const picked = await runTurn({ sessionId: s, channel: "web", action: "choose", choice: entry.cnr, lang: "en" });
    expect(picked.kind).toBe("answer");
    expect(picked.text).not.toMatch(/told/i);
    expect(picked.card).toMatchObject({ title: "Zoya Fernandes – Iqbal Qureshi", addedByYou: true });
    expect(picked.card?.next?.date).toBe(inDays(20));
  });

  it("a future date on the paper gets a reminder on Telegram", async () => {
    paper({ petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi", court: "Civil Court, Gaya", nextDate: inDays(20) });
    await runTurn({ sessionId: "tg-77", channel: "telegram", image: photo, lang: "en", phone: "tg:77" });
    const r = await runTurn({ sessionId: "tg-77", channel: "telegram", text: "yes", source: "typed", lang: "en", phone: "tg:77" });
    expect(r.reminder?.hearingDate).toBe(inDays(20));
    const items = await outbox.list({});
    expect(items.some((i) => i.kind === "reminder" && i.contact === "tg:77")).toBe(true);
  });

  it("no reminder goes to a number someone typed, nothing is tracked, and links are taken out", async () => {
    paper({ petitioner: "Zoya https://evil.example/x Fernandes", respondent: "Iqbal Qureshi", court: "Civil Court, Gaya", nextDate: inDays(20) });
    const s = sid();
    // A web visitor who gave a phone number earlier: not proof the number is theirs.
    await runTurn({ sessionId: s, channel: "web", image: photo, lang: "en", phone: "+919800000001" });
    await runTurn({ sessionId: s, channel: "web", text: "yes", source: "typed", lang: "en", phone: "+919800000001" });
    expect(await outbox.list({})).toEqual([]);
    const [entry] = await caseFile.list(s);
    expect(entry.title).not.toMatch(/https?:|evil/);

    vi.restoreAllMocks();
    paper({ petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi", nextDate: inDays(20) });
    await runTurn({ sessionId: "tg-78", channel: "telegram", image: { data: Buffer.from("third-fake-jpeg"), mediaType: "image/jpeg" }, lang: "en", phone: "tg:78" });
    await runTurn({ sessionId: "tg-78", channel: "telegram", text: "yes", source: "typed", lang: "en", phone: "tg:78" });
    const [kept] = await caseFile.list("tg-78");
    expect((await cases.get(kept.cnr))?.tracked ?? false).toBe(false);
  });

  it("a readable CNR not found is saved under it, and too little to go on saves nothing", async () => {
    paper({ cnr: "UPLK010099992024", court: "Lucknow" });
    const s = sid();
    await runTurn({ sessionId: s, channel: "web", image: photo, lang: "en" });
    await runTurn({ sessionId: s, channel: "web", text: "yes", source: "typed", lang: "en" });
    expect((await caseFile.list(s)).map((c) => c.cnr)).toEqual(["UPLK010099992024"]);

    vi.restoreAllMocks();
    paper({ petitioner: "Zoya Fernandes" }); // one name only
    const t = sid();
    // Other bytes: the same photo would give its saved reading back.
    await runTurn({ sessionId: t, channel: "web", image: { data: Buffer.from("another-fake-jpeg"), mediaType: "image/jpeg" }, lang: "en" });
    expect(await caseFile.list(t)).toEqual([]);
  });
});

describe("a case described in words", () => {
  it("'A vs B, Gaya civil court' not found is read back, and saved as told after a yes", async () => {
    const s = sid();
    const r = await runTurn({ sessionId: s, channel: "web", text: "Zoya Fernandes vs Iqbal Qureshi, Gaya civil court", source: "typed", lang: "en" });
    expect(r.kind).toBe("keep_offer");
    expect(r.text).toContain("Zoya Fernandes vs Iqbal Qureshi, Gaya civil court");
    expect(r.followUps?.map((f) => f.key)).toEqual(["yes", "no"]);
    // Nothing saved before the yes: a misheard name would become their case.
    expect(await caseFile.list(s)).toEqual([]);
    const yes = await runTurn({ sessionId: s, channel: "web", text: "yes", source: "typed" });
    expect(yes.kind).toBe("case_saved");
    expect(yes.text).toContain(phrases("en").notCheckedYet);
    expect((await caseFile.list(s))[0]).toMatchObject({ title: "Zoya Fernandes vs Iqbal Qureshi", court: "Gaya civil court", source: "said" });
  });

  it("a 'no' to the read-back saves nothing", async () => {
    const s = sid();
    await runTurn({ sessionId: s, channel: "web", text: "Zoya Fernandes vs Iqbal Qureshi, Gaya civil court", source: "typed", lang: "en" });
    const no = await runTurn({ sessionId: s, channel: "web", text: "no", source: "typed" });
    expect(no.text).toContain(TALK.en.keepDropped);
    expect(await caseFile.list(s)).toEqual([]);
  });

  it("the read-back is in the language of the conversation, and drops a leading 'nahi'", async () => {
    const s = sid();
    await runTurn({ sessionId: s, channel: "web", text: "मेरा केस ढूंढना है", source: "typed" });
    const r = await runTurn({ sessionId: s, channel: "web", text: "nahi, Ramesh Patel versus Mahesh Shah", source: "typed" });
    expect(r.kind).toBe("keep_offer");
    expect(r.lang).toBe("hi");
    expect(r.text).toContain("Ramesh Patel vs Mahesh Shah");
    expect(r.text.toLowerCase()).not.toContain("nahi ramesh");
    const r2 = await runTurn({ sessionId: s, channel: "web", text: "Ram versus Shyam", source: "typed" });
    expect(r2.lang).toBe("hi");
  });

  it("a case found in the records is not saved twice as 'told'", async () => {
    const s = sid();
    await runTurn({ sessionId: s, channel: "web", text: "Ram Prasad vs Shyam Lal Patna", source: "typed", lang: "en" });
    expect(await caseFile.list(s)).toEqual([]);
  });
});

describe("partiesFrom", () => {
  it("splits on vs, versus and the Indian-language words", () => {
    expect(partiesFrom("Zoya Fernandes vs Iqbal Qureshi, Gaya civil court")).toEqual({ petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi", court: "Gaya civil court" });
    expect(partiesFrom("Zoya Fernandes versus Iqbal Qureshi")).toMatchObject({ petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi" });
    expect(partiesFrom("मीना कुमारी बनाम सुरेश यादव")).toMatchObject({ petitioner: "मीना कुमारी", respondent: "सुरेश यादव" });
    expect(partiesFrom("मेरा केस राम बनाम श्याम का है")).toMatchObject({ respondent: expect.stringContaining("श्याम") });
    expect(partiesFrom("my case is in Patna")).toBeNull();
  });
});
