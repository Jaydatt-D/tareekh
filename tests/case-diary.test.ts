// The case diary: a person's own updates laid over the court record, read
// from loose words, stored per person, and shown on the same journey.

import { beforeEach, describe, expect, it } from "vitest";
import type { CaseRecord } from "@/core/domain/types";
import { draftProblem, withDiary, type DiaryEntry, type DiaryView } from "@/core/diary/overlay";
import { journeyPosition, stepIndex } from "@/core/lexicon/journeys";
import { datesIn, draftFromWords, outcomeIn, soundsLikeUpdate } from "@/core/diary/parse";
import { useMemoryDbForTests } from "@/platform/db";
import { caseDiary } from "@/platform/repositories/case-diary";
import { caseCard } from "@/services/case-card";

// 11 Dec 2026, midday IST.
const NOW = new Date("2026-12-11T06:30:00Z");

function record(over: Partial<CaseRecord> = {}): CaseRecord {
  return {
    cnr: "BRPT010012342023",
    caseType: { label: "Title Suit", family: "civil" },
    court: { name: "Civil Judge, Patna", district: "Patna", state: "Bihar" },
    petitioners: [{ name: "Ram Kumar" }],
    respondents: [{ name: "Shyam Lal" }],
    status: { disposed: false },
    hearings: [
      { date: "2026-09-01", purposeRaw: "Appearance", stage: "appearance" },
      { date: "2026-10-15", purposeRaw: "W.S.", stage: "written_statement" },
    ],
    nextHearing: { date: "2026-12-11", purposeRaw: "Issues", stage: "issues" },
    orders: [],
    source: { kind: "cache", provider: "test", observedAt: "2026-12-01T00:00:00Z" },
    ...over,
  };
}

const stepOf = (v: DiaryView, stage: Parameters<typeof stepIndex>[1]) => stepIndex(journeyPosition(v.record).steps, stage);

let nextId = 1;
const entry = (e: Partial<DiaryEntry>): DiaryEntry => ({ id: nextId++, cnr: "BRPT010012342023", createdAt: "2026-12-11T07:00:00Z", happenedOn: "2026-12-11", by: "typed", ...e });

describe("laying the diary over the court record: the newest information wins", () => {
  it("no entries: the court record as it is", () => {
    const v = withDiary(record(), [], NOW);
    expect(v.nextBy).toBe("court");
    expect(v.index).toBe(v.courtIndex);
    expect(v.indexByYou).toBe(false);
  });

  it("the court record hasn't caught up: the person's update moves the case on, marked as theirs", () => {
    const v = withDiary(record(), [entry({ stage: "plaintiff_evidence", nextDate: "2027-01-15", nextStage: "plaintiff_evidence" })], NOW);
    expect(v.record.nextHearing).toMatchObject({ date: "2027-01-15", by: "you" });
    expect(v.nextBy).toBe("you");
    expect(v.indexByYou).toBe(true);
    expect(v.index).toBeGreaterThan(v.courtIndex);
    expect(v.record.hearings.at(-1)).toMatchObject({ date: "2026-12-11", stage: "plaintiff_evidence", by: "you" });
  });

  it("the court record lists another date: the person's newer date is used, and the court's is named beside it", () => {
    const court = record({ nextHearing: { date: "2027-01-20", purposeRaw: "P.E.", stage: "plaintiff_evidence" } });
    const v = withDiary(court, [entry({ nextDate: "2027-01-15" })], NOW);
    expect(v.record.nextHearing).toMatchObject({ date: "2027-01-15", by: "you" });
    expect(v.nextBy).toBe("you");
    expect(v.conflict).toEqual({ court: "2027-01-20", you: "2027-01-15" });
  });

  it("an earlier date than the court's is fine too (a date brought forward)", () => {
    const court = record({ nextHearing: { date: "2027-02-20", purposeRaw: "P.E.", stage: "plaintiff_evidence" } });
    expect(withDiary(court, [entry({ nextDate: "2026-12-20" })], NOW).record.nextHearing?.date).toBe("2026-12-20");
  });

  it("the court still lists an older next date: the person's date and step are used", () => {
    // Court: next 13 Dec for W.S. Person: today evidence was heard, next 20 Jan.
    const court = record({ nextHearing: { date: "2026-12-13", purposeRaw: "For W.S.", stage: "written_statement" } });
    const v = withDiary(court, [entry({ stage: "evidence", nextDate: "2027-01-20" })], NOW);
    expect(v.record.nextHearing?.date).toBe("2027-01-20");
    expect(v.conflict).toEqual({ court: "2026-12-13", you: "2027-01-20" });
    expect(v.indexByYou).toBe(true);
    expect(v.index).toBeGreaterThan(v.courtIndex);
  });

  it("the court record has a hearing after the person's update: the court has caught up, and it is used", () => {
    const court = record({
      hearings: [...record().hearings, { date: "2026-12-05", purposeRaw: "W.S.", stage: "written_statement" }],
      nextHearing: { date: "2027-01-20", purposeRaw: "W.S.", stage: "written_statement" },
    });
    const v = withDiary(court, [entry({ happenedOn: "2026-11-20", stage: "plaintiff_evidence", nextDate: "2026-12-30" })], NOW);
    expect(v.record.nextHearing?.date).toBe("2027-01-20");
    expect(v.nextBy).toBe("court");
    expect(v.indexByYou).toBe(false);
    expect(v.conflict).toBeUndefined();
  });

  it("the same date from both: nothing to name", () => {
    const court = record({ nextHearing: { date: "2027-01-15", purposeRaw: "P.E.", stage: "plaintiff_evidence" } });
    expect(withDiary(court, [entry({ nextDate: "2027-01-15" })], NOW).conflict).toBeUndefined();
  });

  it("the step can go back: a case returned to an earlier stage shows there", () => {
    const v = withDiary(record(), [entry({ stage: "notice" })], NOW);
    expect(v.indexByYou).toBe(true);
    expect(v.index).toBeLessThan(v.courtIndex);
    // Today's hearing is the one they report on: no next date is known yet.
    expect(v.record.nextHearing).toBeUndefined();
  });

  it("decided, as the person tells it: no next date, the journey is done, the outcome is kept", () => {
    const court = record({ nextHearing: { date: "2027-01-03", purposeRaw: "Evidence", stage: "evidence" } });
    const v = withDiary(court, [entry({ stage: "judgment", outcome: "won" })], NOW);
    expect(v.record.status).toMatchObject({ disposed: true, decisionDate: "2026-12-11", nature: "won" });
    expect(v.record.nextHearing).toBeUndefined();
    expect(v.decidedBy).toBe("you");
    expect(v.conflict).toBeUndefined();
  });

  it("a case decided in the court record opens again when the person tells of a later hearing", () => {
    const v = withDiary(record({ status: { disposed: true, decisionDate: "2026-12-01" }, nextHearing: undefined }), [entry({ stage: "arguments", nextDate: "2027-01-15" })], NOW);
    expect(v.record.status.disposed).toBe(false);
    expect(v.record.nextHearing?.date).toBe("2027-01-15");
  });

  it("'no next date yet': the court's old date is not shown as the next date", () => {
    const court = record({ nextHearing: { date: "2027-01-03", purposeRaw: "Evidence", stage: "evidence" } });
    const v = withDiary(court, [entry({ noNext: true })], NOW);
    expect(v.record.nextHearing).toBeUndefined();
    expect(v.nextBy).toBeUndefined();
  });

  it("an update with only what happened keeps a court date still ahead", () => {
    const court = record({ nextHearing: { date: "2027-01-03", purposeRaw: "Evidence", stage: "evidence" } });
    expect(withDiary(court, [entry({ stage: "issues" })], NOW).record.nextHearing?.date).toBe("2027-01-03");
  });

  it("the newest day counts, not the newest typed: an older day added later does not move the case", () => {
    const v = withDiary(record(), [entry({ happenedOn: "2026-12-10", stage: "arguments", nextDate: "2027-01-15", createdAt: "2026-12-10T07:00:00Z" }), entry({ happenedOn: "2026-11-20", stage: "notice", createdAt: "2026-12-11T07:00:00Z" })], NOW);
    expect(v.record.nextHearing?.date).toBe("2027-01-15");
    expect(v.index).toBe(stepOf(v, "arguments"));
  });

  it("a note on a day the court record has rides on that day, not a second one", () => {
    const v = withDiary(record(), [entry({ happenedOn: "2026-10-15", note: "lawyer did not come" })], NOW);
    const days = v.record.hearings.filter((h) => h.date === "2026-10-15");
    expect(days).toHaveLength(1);
    expect(days[0].by).toBeUndefined();
    expect(days[0].note).toBe("lawyer did not come");
  });

  it("a next date already past is not shown as the next date", () => {
    const v = withDiary(record({ nextHearing: undefined }), [entry({ happenedOn: "2026-11-01", nextDate: "2026-12-01" })], NOW);
    expect(v.record.nextHearing).toBeUndefined();
  });

  it("only this case's entries count", () => {
    const v = withDiary(record(), [entry({ cnr: "DLND010009872019", nextDate: "2027-01-15" })], NOW);
    expect(v.nextBy).toBe("court");
  });

  it("checks a draft before it is saved", () => {
    expect(draftProblem({ happenedOn: "2026-12-11" }, NOW)).toBe("empty");
    expect(draftProblem({ happenedOn: "2026-12-12", stage: "arguments" }, NOW)).toBe("future_day");
    expect(draftProblem({ happenedOn: "2026-12-11", nextDate: "2026-12-10" }, NOW)).toBe("past_next");
    expect(draftProblem({ happenedOn: "2026-12-11", nextDate: "2027-01-15" }, NOW)).toBeNull();
    expect(draftProblem({ happenedOn: "2026-12-11", outcome: "won" }, NOW)).toBeNull();
    expect(draftProblem({ happenedOn: "2026-12-11", noNext: true }, NOW)).toBeNull();
  });
});

describe("reading an update from loose words", () => {
  it("Hinglish: what happened today and the next date", () => {
    expect(draftFromWords("aaj gawahi ho gayi, agli tareekh 15 January mili", NOW)).toMatchObject({ happenedOn: "2026-12-11", stage: "evidence", nextDate: "2027-01-15" });
  });

  it("Hindi, the next date only", () => {
    expect(draftFromWords("अगली तारीख 20 जनवरी मिली है", NOW)).toMatchObject({ nextDate: "2027-01-20" });
  });

  it("numbers with slashes, and what the next date is for", () => {
    expect(draftFromWords("adjourned today. next date 05/02/2027 for arguments", NOW)).toMatchObject({ stage: "adjourned", nextDate: "2027-02-05", nextStage: "arguments" });
  });

  it("a past day named: that is when it happened", () => {
    expect(draftFromWords("10 December ko bahas hui", NOW)).toMatchObject({ happenedOn: "2026-12-10", stage: "arguments" });
    expect(draftFromWords("10 December ko bahas hui", NOW)?.nextDate).toBeUndefined();
  });

  it("one date and no cue: a date given is ahead, a day it happened is behind", () => {
    expect(draftFromWords("15 January ko hai", NOW)).toMatchObject({ happenedOn: "2026-12-11", nextDate: "2027-01-15" });
    expect(draftFromWords("aaj adjourn ho gaya, 15 jan ko aana hai", NOW)).toMatchObject({ stage: "adjourned", nextDate: "2027-01-15" });
    expect(draftFromWords("20 January ki tareekh mili", NOW)?.nextDate).toBe("2027-01-20");
  });

  it("two dates and no cue: the day it happened, then the next date", () => {
    expect(draftFromWords("5 December ko gawahi hui, 20 January ko phir aana hai", NOW)).toMatchObject({ happenedOn: "2026-12-05", stage: "evidence", nextDate: "2027-01-20" });
  });

  it("Tamil and Bengali next dates", () => {
    expect(draftFromWords("அடுத்த தேதி 15 ஜனவரி", NOW)?.nextDate).toBe("2027-01-15");
    expect(draftFromWords("পরের তারিখ ৩ ফেব্রুয়ারি", NOW)?.nextDate).toBe("2027-02-03");
  });

  it("the date changed: the new one is the next date", () => {
    expect(soundsLikeUpdate("tareekh badal gayi, agli 15 jan")).toBe(true);
    expect(draftFromWords("tareekh badal gayi, agli 15 jan", NOW)?.nextDate).toBe("2027-01-15");
    expect(draftFromWords("तारीख़ बदल गई, अगली तारीख 15 जनवरी", NOW)?.nextDate).toBe("2027-01-15");
  });

  it("a question is not an update", () => {
    expect(soundsLikeUpdate("agli tareekh kab hai")).toBe(false);
    expect(soundsLikeUpdate("अगली तारीख क्या है?")).toBe(false);
    expect(soundsLikeUpdate("when is the next date")).toBe(false);
  });

  it("telling is an update", () => {
    expect(soundsLikeUpdate("aaj gawahi ho gayi, agli tareekh 15 January mili")).toBe(true);
    expect(soundsLikeUpdate("next date 15 January")).toBe(true);
    expect(soundsLikeUpdate("आज बहस हुई")).toBe(true);
  });

  it("finds each date once", () => {
    expect(datesIn("15 January 2027")).toHaveLength(1);
    expect(datesIn("15/01/2027 aur 20 jan")).toHaveLength(2);
  });

  it("words with nothing to note: kept as a note only", () => {
    expect(draftFromWords("lawyer nahi aaya", NOW)).toEqual({ happenedOn: "2026-12-11", note: "lawyer nahi aaya" });
  });
});

describe("reading how a case ended, and 'no next date'", () => {
  it("asking how long until the case ends is a question, not an ending", () => {
    for (const t of ["केस ख़त्म होने में कितना टाइम लगेगा", "case khatam hone mein kitna time lagega", "how long until my case is over", "when will the case be decided"]) expect(outcomeIn(t), t).toBeUndefined();
    expect(outcomeIn("केस ख़त्म हो गया")).toBe("decided");
  });

  const read = (w: string) => draftFromWords(w, NOW);
  it("won, lost, settled, withdrawn, dismissed, or just decided", () => {
    expect(read("judge passed the judgement in our favour and we won the case")).toMatchObject({ stage: "judgment", outcome: "won" });
    expect(read("faisla ho gaya, hum jeet gaye")).toMatchObject({ outcome: "won" });
    expect(read("फैसला हो गया, हम जीत गए")).toMatchObject({ outcome: "won" });
    expect(read("we lost the case")).toMatchObject({ outcome: "lost" });
    expect(read("case haar gaye")).toMatchObject({ outcome: "lost" });
    expect(read("compromise ho gaya dono party mein")).toMatchObject({ outcome: "settled" });
    expect(read("the case was dismissed")).toMatchObject({ outcome: "dismissed" });
    expect(read("we withdrew the case")).toMatchObject({ outcome: "withdrawn" });
    expect(read("judgment passed, case disposed")).toMatchObject({ outcome: "decided" });
    expect(read("case khatam ho gaya")).toMatchObject({ outcome: "decided" });
  });

  it("a judgment ahead is not a decided case", () => {
    expect(read("next date 5 January for judgment")?.outcome).toBeUndefined();
    expect(read("judgment reserved, next date 5 January")?.outcome).toBeUndefined();
    expect(soundsLikeUpdate("will we win the case?")).toBe(false);
  });

  it("a side matter decided is not the case decided", () => {
    expect(read("bail granted in our favour")?.outcome).toBeUndefined();
    expect(read("stay order in our favour")?.outcome).toBeUndefined();
    expect(read("bail application dismissed")?.outcome).toBeUndefined();
  });

  it("no next date, in a few ways", () => {
    expect(read("there is no next date")).toMatchObject({ noNext: true });
    expect(read("koi agli tareekh nahi mili")).toMatchObject({ noNext: true });
    expect(read("next date not given yet")).toMatchObject({ noNext: true });
    expect(read("अगली तारीख नहीं मिली")).toMatchObject({ noNext: true });
  });

  it("an outcome or 'no next date' sounds like an update, so it is read back, not asked for again", () => {
    expect(soundsLikeUpdate("can you update this case, judge passed the judgement in our favour and we won the case")).toBe(true);
    expect(soundsLikeUpdate("there is no next date")).toBe(true);
  });
});

describe("the diary on the case card", () => {
  beforeEach(() => useMemoryDbForTests());

  it("stores per person, shows on the journey and the timeline, and removes only one's own", async () => {
    const a = await caseDiary.add("web-a", "BRPT010012342023", { happenedOn: "2026-12-11", stage: "plaintiff_evidence", nextDate: "2027-01-15" }, "typed");
    await caseDiary.add("web-b", "BRPT010012342023", { happenedOn: "2026-12-11", note: "someone else" }, "typed");
    const mine = await caseDiary.list("web-a", "BRPT010012342023");
    expect(mine).toHaveLength(1);

    const card = await caseCard(record(), "en", { now: NOW, diary: mine });
    expect(card.next).toMatchObject({ date: "2027-01-15", by: "you" });
    expect(card.journey.byYou).toBe(true);
    expect(card.journey.index).toBeGreaterThan(card.journey.courtIndex);
    expect(card.timeline[0]).toMatchObject({ date: "2027-01-15", future: true, by: "you" });
    expect(card.timeline.find((t) => t.date === "2026-12-11")).toMatchObject({ by: "you", entryId: a.id });
    expect(card.timeline.find((t) => t.date === "2026-10-15")?.gapDays).toBe(44);
    expect(card.diary).toHaveLength(1);
    // The facts are the case as the person knows it: their newer date is the one spoken.
    expect(card.facts.find((f) => f.key === "next_date")?.spoken).toContain("15");

    expect(await caseDiary.remove("web-b", a.id)).toBe(false);
    expect(await caseDiary.remove("web-a", a.id)).toBe(true);
    expect(await caseDiary.list("web-a", "BRPT010012342023")).toHaveLength(0);
  });
});

describe("asking to update a case, from the chat", () => {
  beforeEach(async () => {
    await useMemoryDbForTests();
  });

  const afterOpening = async (id: string, text: string, lang: "en" | "hi" = "en") => {
    const { runTurn } = await import("@/services/turn-service");
    await runTurn({ sessionId: id, channel: "web", action: "open_case", cnr: "BRPT010012342023", lang });
    return runTurn({ sessionId: id, channel: "web", text, source: "typed" });
  };

  it("'update my case' asks what happened and the new date, instead of searching for a case", async () => {
    for (const [i, text] of ["update my case", "I want to update my case", "case update karna hai", "how do I update the next date?", "change the date of my case"].entries()) {
      const r = await afterOpening(`want-update-${i}`, text);
      expect(r.kind, text).toBe("diary_confirm");
      expect(r.text, text).toMatch(/what happened at the hearing/i);
    }
    const hi = await afterOpening("want-update-hi", "मेरा केस अपडेट करना है", "hi");
    expect(hi.text).toMatch(/अगली तारीख क्या मिली/);
  });

  it("then the update itself is read back to save", async () => {
    const { runTurn } = await import("@/services/turn-service");
    await afterOpening("want-update-then", "update my case");
    const r = await runTurn({ sessionId: "want-update-then", channel: "web", text: "next date 20 January", source: "typed" });
    expect(r.kind).toBe("diary_confirm");
    expect(r.text).toMatch(/20 January.*save/i);
  });

  it("after being asked, a bare date is the next date, and a bare event is what happened", async () => {
    const { runTurn } = await import("@/services/turn-service");
    await afterOpening("asked-date", "update my case");
    const date = await runTurn({ sessionId: "asked-date", channel: "web", text: "20 January", source: "typed" });
    expect(date.kind).toBe("diary_confirm");
    expect(date.text).toMatch(/next date is 20 January/i);
    await afterOpening("asked-event", "update my case");
    const event = await runTurn({ sessionId: "asked-event", channel: "web", text: "evidence was recorded", source: "typed" });
    expect(event.kind).toBe("diary_confirm");
    expect(event.text).toMatch(/save/i);
  });

  it("'any update on my case?' is still a question about the case, not an update", async () => {
    for (const [i, text] of ["any update on my case?", "what is the latest update", "case ka kya update hai"].entries()) {
      const r = await afterOpening(`asks-update-${i}`, text);
      expect(r.kind, text).not.toBe("diary_confirm");
    }
  });
});
