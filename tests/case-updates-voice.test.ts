// Telling Tareekh about your own hearing, general rules, and the
// conversation fixes from the code review: closed questions, "don't stop",
// "haan na", "thank you", unknown legal words, partial CNRs.

import { shortDate } from "@/core/speech/format";
import { beforeEach, describe, expect, it } from "vitest";
import type { Session, Understanding } from "@/core/domain/types";
import { answersStage, decide } from "@/core/dialogue/policy";
import { stopRemindersCommand } from "@/core/nlu/commands";
import { isNo, isYes, mergeUnderstanding, understandByRules } from "@/core/nlu/rules";
import { RULES, RULE_TOPICS, ruleAsked } from "@/core/rules/topics";
import { DIARY } from "@/core/diary/words";
import { MORE } from "@/core/diary/words-more";
import { SMALL_TALK } from "@/core/i18n/small-talk";
import { LANG_CODES } from "@/core/domain/types";
import { useMemoryDbForTests } from "@/platform/db";
import { caseDiary } from "@/platform/repositories/case-diary";
import { runTurn } from "@/services/turn-service";

let n = 0;
const sid = () => `diary-session-${++n}-${Date.now()}`;

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_|^CLOUDFLARE_/.test(k)) delete process.env[k];
  await useMemoryDbForTests();
});

async function onCase(s: string) {
  await runTurn({ sessionId: s, channel: "web", text: "Ram Prasad vs Shyam Lal Patna", source: "browser" });
  const a = await runTurn({ sessionId: s, channel: "web", text: "haan", source: "browser" });
  expect(a.kind).toBe("answer");
  return a;
}

describe("a case update by voice", () => {
  it("reads it back, saves it after a yes, and shows it on the card", async () => {
    const s = sid();
    await onCase(s);
    const ask = await runTurn({ sessionId: s, channel: "web", text: "aaj gawahi ho gayi, agli tareekh 15 January mili", source: "browser" });
    expect(ask.kind).toBe("diary_confirm");
    expect(ask.expectsReply).toBe(true);
    // Yes and No can be tapped as well as said.
    expect(ask.followUps?.map((f) => f.key)).toEqual(["yes", "no"]);
    // Nothing is saved before the yes.
    expect(await caseDiary.list(s, "BRPT010012342023")).toHaveLength(0);

    const saved = await runTurn({ sessionId: s, channel: "web", text: "haan", source: "browser" });
    expect(saved.kind).toBe("diary_saved");
    // Saved, and the new date is the one reminders follow now.
    const entries = await caseDiary.list(s, "BRPT010012342023");
    // "15 जनवरी", with the year when that is not this year.
    expect(saved.text).toContain(MORE.hi.savedNext(shortDate(entries[0].nextDate!, "hi")));
    expect(entries[0].nextDate).toMatch(/-01-15$/);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ stage: "evidence", by: "said" });
    expect(saved.card?.diary).toHaveLength(1);
    expect(saved.card?.timeline.some((t) => t.by === "you")).toBe(true);
  });

  it("a no keeps nothing", async () => {
    const s = sid();
    await onCase(s);
    await runTurn({ sessionId: s, channel: "web", text: "next date 15 January mili", source: "browser" });
    const no = await runTurn({ sessionId: s, channel: "web", text: "nahi", source: "browser" });
    expect(no.text).toBe(DIARY.hi.dropped);
    expect(await caseDiary.list(s, "BRPT010012342023")).toHaveLength(0);
  });

  it("asking the next date is a question, not an update", async () => {
    const s = sid();
    await onCase(s);
    const q = await runTurn({ sessionId: s, channel: "web", text: "agli tareekh kab hai", source: "browser" });
    expect(q.kind).toBe("follow_up");
  });

  it("before any case: asks which case", async () => {
    const t = await runTurn({ sessionId: sid(), channel: "web", text: "aaj bahas hui, agli tareekh 20 January", source: "browser" });
    expect(t.kind).toBe("no_case");
  });
});

describe("general rules", () => {
  it("answers with the hand-written words, in the person's language", async () => {
    const t = await runTurn({ sessionId: sid(), channel: "web", text: "mere case mein tareekh pe tareekh kyon milti hai", source: "browser" });
    expect(t.kind).toBe("rule");
    expect(t.text).toBe(RULES.hi.adjournments.a);
  });

  it("knows each topic by its words", () => {
    expect(ruleAsked("order ki copy kaise milegi")).toBe("order_copy");
    expect(ruleAsked("agar main tareekh pe nahi ja paya to kya hoga")).toBe("missed_date");
    expect(ruleAsked("can I appeal against the judgment")).toBe("appeal");
    expect(ruleAsked("tareekh kitni baar badal sakti hai?")).toBe("adjournments");
    expect(ruleAsked("how many times can the date change?")).toBe("adjournments");
  });

  it("every topic is written in every language, with no placeholder left", () => {
    for (const lang of LANG_CODES) for (const topic of RULE_TOPICS) {
      expect(RULES[lang][topic].a.length, `${lang} ${topic}`).toBeGreaterThan(40);
      expect(RULES[lang][topic].q.length).toBeGreaterThan(5);
    }
  });

  it("whether they should appeal is advice, not a rule", () => {
    expect(understandByRules("kya mujhe appeal karna chahiye", "idle", "hi").intent).toBe("advice");
  });
});

const session = (over: Partial<Session> = {}): Session => ({ id: "s", channel: "web", lang: "hi", langPinned: false, stage: "idle", failures: 0, misses: 0, turnCount: 3, createdAt: "", updatedAt: "", ...over });
const u = (intent: Understanding["intent"], slots: Understanding["slots"] = {}): Understanding => ({ intent, slots, confidence: 0.9, by: "llm" });

describe("fixes from the review", () => {
  it("a legal word with no plain meaning gets a fixed reply, not a crash", async () => {
    expect(decide(session({ lastCnr: "BRPT010012342023" }), u("ask_meaning"), "affidavit ka matlab kya hai")).toEqual({ do: "meaning_unknown" });
    for (const lang of LANG_CODES) expect(SMALL_TALK[lang].termUnknown).toContain("15100");
  });

  it("\"don't stop the reminders\" does not stop them", () => {
    expect(stopRemindersCommand("reminder band mat karo")).toBe(false);
    expect(stopRemindersCommand("please don't stop the reminders")).toBe(false);
    expect(stopRemindersCommand("yaad dilana mat bhoolna")).toBe(false);
    expect(stopRemindersCommand("yaad mat dilana")).toBe(true);
    expect(stopRemindersCommand("reminder band karo")).toBe(true);
    expect(understandByRules("nahi, reminder band mat karo", "stop_offer", "hi").intent).toBe("no");
  });

  it("\"haan na\" is a yes", () => {
    expect(isYes("haan na")).toBe(true);
    expect(isNo("haan na, wahi hai")).toBe(false);
    expect(isYes("हो ना")).toBe(true);
    expect(isNo("nahi")).toBe(true);
  });

  it("\"thank you\" is not searched for as a case", async () => {
    const t = await runTurn({ sessionId: sid(), channel: "web", text: "thank you", source: "browser" });
    // Two words say nothing of the language: the default (Hindi) stays.
    expect(t.text).toBe(SMALL_TALK.hi.anythingElse);
  });

  it("a question while waiting for the rest of a CNR is not read as digits", () => {
    const d = decide(session({ stage: "await_cnr_rest", partialCnr: "BRPT01", lastCnr: "BRPT010012342023" }), understandByRules("pichhli baar kya hua bata do", "await_cnr_rest", "hi"), "pichhli baar kya hua bata do");
    expect(d.do).not.toBe("ask_rest_of_cnr");
  });

  it("an earlier question is closed when the reply is about something else", () => {
    expect(answersStage("confirm", { do: "follow_up", cnr: "X", kind: "next_date" })).toBe(false);
    expect(answersStage("assist_offer", { do: "follow_up", cnr: "X", kind: "next_date" })).toBe(false);
    expect(answersStage("confirm", { do: "answer", cnr: "X" })).toBe(true);
  });

  it("closed in a real conversation: a later 'theek hai' does not create a volunteer request", async () => {
    const s = sid();
    await onCase(s);
    await runTurn({ sessionId: s, channel: "web", text: "aage kya hoga", source: "browser" });
    const ok = await runTurn({ sessionId: s, channel: "web", text: "theek hai", source: "browser" });
    expect(ok.kind).not.toBe("assist_queued");
  });

  it("'nahi rehne do' while asked for a number declines the reminder", () => {
    const d = decide(session({ stage: "await_phone", lastCnr: "BRPT010012342023" }), understandByRules("nahi rehne do", "await_phone", "hi"), "nahi rehne do");
    expect(d.do).toBe("remind_declined");
  });

  it("the model's full CNR does not replace a part the person said", () => {
    const rules = understandByRules("BRPT 01 00 1234", "idle", "hi");
    expect(rules.slots.partialCnr).toBeTruthy();
    const merged = mergeUnderstanding(rules, { intent: "provide_cnr", slots: { cnr: "BRPT010012342023" }, confidence: 0.9, by: "llm" });
    expect(merged.slots.cnr).toBeUndefined();
    expect(merged.slots.partialCnr).toBe(rules.slots.partialCnr);
  });

  it("a pasted CNR or 'ok' doesn't switch a Hindi conversation to English", async () => {
    const s = sid();
    await runTurn({ sessionId: s, channel: "web", text: "namaste, mera case dekhna hai", source: "browser" });
    const t = await runTurn({ sessionId: s, channel: "web", text: "BRPT010012342023", source: "typed" });
    expect(t.lang).toBe("hi");
  });
});
