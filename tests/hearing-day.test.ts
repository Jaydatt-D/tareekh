// Hearing-day help: courtroom, a rough time from the list number, what to
// bring, a stage tip; the voice question in every language; the morning-of
// reminder.

import { beforeEach, describe, expect, it } from "vitest";
import { LANG_CODES } from "@/core/domain/types";
import { hearingDayPlan, slotFor } from "@/core/hearing/day";
import { HEARING_DAY } from "@/core/hearing/phrases";
import { composeDayOf, hearingDayLines } from "@/core/grounding/templates";
import { understandByRules } from "@/core/nlu/rules";
import { courtNumberFrom, listItemFrom } from "@/adapters/courts/normalize";
import { sampleCases } from "@/adapters/courts/sample-data";
import { useMemoryDbForTests } from "@/platform/db";
import { outbox } from "@/platform/repositories/outbox";
import { dayOfTime, outboxService } from "@/services/outbox-service";
import { runTurn } from "@/services/turn-service";

const byCnr = (cnr: string) => sampleCases().find((c) => c.cnr === cnr)!;

describe("hearing-day plan", () => {
  it("turns the list number into a coarse slot, never a time", () => {
    expect([slotFor(3), slotFor(15), slotFor(16), slotFor(40), slotFor(41)]).toEqual(["early", "early", "morning", "morning", "afternoon"]);
  });

  it("Patna: court room 4, number 23 on the list, before lunch, no stage tip for W.S.", () => {
    expect(hearingDayPlan(byCnr("BRPT010012342023"))).toMatchObject({ room: "4", item: 23, slot: "morning" });
  });

  it("an evidence hearing gets the evidence tip", () => {
    expect(hearingDayPlan(byCnr("GJAH020061232024"))?.tip).toBe("evidence");
  });

  it("a decided case has no hearing day", () => {
    expect(hearingDayPlan(byCnr("DLND010009872019"))).toBeUndefined();
  });

  it("without a courtroom, says to ask at the help desk", () => {
    const lines = hearingDayLines(byCnr("UPLK020034562023"), "en")!;
    expect(lines[0]).toBe(HEARING_DAY.en.noRoom);
  });
});

describe("eCourts fields", () => {
  it("reads the court number from 'court_number_and_judge'", () => {
    expect(courtNumberFrom({ court_number_and_judge: "4-Civil Judge (Sr. Div.)" })).toBe("4");
    expect(courtNumberFrom({ court_number_and_judge: "Court No. 12 - ACMM" })).toBe("12");
    expect(courtNumberFrom({ court_number: "Court No. 7" })).toBe("7");
    expect(courtNumberFrom({ court_number_and_judge: "Principal Judge" })).toBeUndefined();
  });
  it("reads the list number when given", () => {
    expect(listItemFrom({ cause_list_item: "23" })).toBe(23);
    expect(listItemFrom({ sr_no: 0 })).toBeUndefined();
  });
});

describe("asking about the hearing day", () => {
  it("each language's button sentence is understood", () => {
    for (const lang of LANG_CODES) {
      expect(understandByRules(HEARING_DAY[lang].say, "idle", lang).intent, `${lang}: ${HEARING_DAY[lang].say}`).toBe("hearing_day");
    }
  });
  it("'what should I bring?' is a practical question, not a request for legal advice", () => {
    expect(understandByRules("what should I bring tomorrow?", "idle", "en").intent).toBe("hearing_day");
  });
  it("every language's lines carry the courtroom and list number from the record", () => {
    for (const lang of LANG_CODES) {
      const text = hearingDayLines(byCnr("BRPT010012342023"), lang)!.join(" ");
      expect(text, lang).toContain("4");
      expect(text, lang).toContain("23");
    }
  });
});

describe("hearing-day flow (no keys)", () => {
  beforeEach(async () => {
    for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_/.test(k)) delete process.env[k];
    await useMemoryDbForTests();
  });

  it("'kya lekar jaana hai' after finding the case", async () => {
    const s = `day-${Math.random()}`;
    await runTurn({ sessionId: s, channel: "web", text: "Ram Prasad versus Shyam Lal, Patna", source: "browser" });
    await runTurn({ sessionId: s, channel: "web", text: "haan", source: "browser" });
    const t = await runTurn({ sessionId: s, channel: "web", text: "kya lekar jaana hai, kaun sa court room?", source: "browser" });
    expect(t.kind).toBe("hearing_day");
    expect(t.text).toContain("कोर्ट रूम 4");
    expect(t.text).toContain("आधार");
    expect(t.card?.hearingDay?.lines.length).toBeGreaterThan(2);
  });

  it("subscribing also queues a morning-of message with the courtroom", async () => {
    const record = byCnr("BRPT010012342023");
    await outboxService.subscribe(record, "+919800000001", "whatsapp", "hi");
    const items = await outbox.list({ cnr: record.cnr });
    expect(items.length).toBe(2);
    const dayOf = items.find((i) => i.text === composeDayOf(record, "hi"));
    expect(dayOf?.scheduledFor).toBe(dayOfTime(record.nextHearing!.date));
    expect(dayOf?.text).toContain("आज");
  });
});
