// "How long this step usually takes": episodes from hearing histories, the
// minimum-cases rule, the court → all-courts fallback, and the wording
// (always "not a promise for your case"; "sample cases" in sample mode).

import { beforeEach, describe, expect, it } from "vitest";
import type { CaseRecord } from "@/core/domain/types";
import { classifyPurpose } from "@/core/lexicon/stages";
import { collectDurations, episodes, span, typicalDuration } from "@/core/insights/durations";
import { DURATION } from "@/core/insights/phrases";
import { durationSentence } from "@/core/grounding/templates";
import { LANG_CODES } from "@/core/domain/types";
import { sampleCases } from "@/adapters/courts/sample-data";
import { useMemoryDbForTests } from "@/platform/db";
import { insights } from "@/services/insights-service";
import { runTurn } from "@/services/turn-service";

function civil(cnr: string, steps: [string, string][], decided?: string): CaseRecord {
  return {
    cnr,
    caseType: { label: "Original Suit", family: "civil" },
    court: { name: "Test court", district: "", state: "" },
    petitioners: [{ name: "A" }],
    respondents: [{ name: "B" }],
    status: decided ? { disposed: true, decisionDate: decided } : { disposed: false },
    hearings: steps.map(([date, purpose]) => ({ date, purposeRaw: purpose, stage: classifyPurpose(purpose, "civil") })),
    orders: [],
    source: { kind: "live", provider: "test", observedAt: new Date().toISOString() },
  };
}

describe("episodes", () => {
  it("measures each step from its first hearing to the first hearing of a later step", () => {
    const r = civil("XXAA010000012020", [
      ["2024-01-01", "S/R awaited"],
      ["2024-02-01", "Adjourned"],
      ["2024-03-01", "For W.S."],
      ["2024-04-01", "S/R awaited"], // a step back: still the written-reply step
      ["2024-06-01", "Issues"],
    ]);
    expect(episodes(r)).toEqual([
      { stage: "notice", days: 60 },
      { stage: "written_statement", days: 92 },
    ]);
  });

  it("the step a pending case is on is not finished, so it is not counted", () => {
    const r = civil("XXAA010000022020", [["2024-01-01", "For W.S."]]);
    expect(episodes(r)).toEqual([]);
  });
});

describe("typical duration", () => {
  const finished = (i: number, days: number, prefix = "XXAA01") =>
    civil(`${prefix}${String(i).padStart(6, "0")}2020`, [["2024-01-01", "For W.S."], [new Date(Date.parse("2024-01-01") + days * 864e5).toISOString().slice(0, 10), "Issues"]], "2025-01-01");
  const pending = civil("XXAA019999992024", [["2025-05-01", "For W.S."]]);

  it("needs enough finished cases, then gives the median for this court", () => {
    const four = collectDurations([30, 60, 90, 120].map((d, i) => finished(i, d)));
    expect(typicalDuration(four, pending, 5)).toBeUndefined();
    const five = collectDurations([30, 60, 90, 120, 400].map((d, i) => finished(i, d)));
    expect(typicalDuration(five, pending, 5)).toEqual({ days: 90, cases: 5, scope: "court" });
  });

  it("falls back to all courts when this court has too few", () => {
    const stats = collectDurations([30, 60, 90, 120, 150].map((d, i) => finished(i, d, "YYBB02")));
    expect(typicalDuration(stats, pending, 5)).toEqual({ days: 90, cases: 5, scope: "all" });
  });

  it("speaks weeks under two months and months after", () => {
    expect(span(20)).toEqual({ unit: "weeks", n: 3 });
    expect(span(149)).toEqual({ unit: "months", n: 5 });
  });
});

describe("wording", () => {
  const patna = sampleCases().find((c) => c.cnr === "BRPT010012342023")!;

  it("always says it is not a promise, and marks sample cases", () => {
    for (const lang of LANG_CODES) {
      const text = durationSentence(patna, lang, { days: 149, cases: 8, scope: "court", sample: true })!;
      expect(text, lang).toContain(DURATION[lang].notPromise);
      expect(text, lang).toContain("8");
      expect(text, lang).toContain("5");
    }
  });

  it("says when there is not enough data, and says nothing for a decided case", () => {
    expect(durationSentence(patna, "en", null)).toBe(DURATION.en.notEnough);
    const decided = sampleCases().find((c) => c.status.disposed)!;
    expect(durationSentence(decided, "en", null)).toBeUndefined();
  });
});

describe("in conversation (sample mode)", () => {
  beforeEach(async () => {
    for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_/.test(k)) delete process.env[k];
    await useMemoryDbForTests();
    insights.reset();
  });

  it("'kitna time lagega' answers with the step and how long it usually takes", async () => {
    const s = `dur-${Math.random()}`;
    await runTurn({ sessionId: s, channel: "web", text: "Ram Prasad versus Shyam Lal, Patna", source: "browser" });
    const answer = await runTurn({ sessionId: s, channel: "web", text: "haan", source: "browser" });
    expect(answer.card?.journey.typical).toContain("निपटे केसों");
    expect(answer.card?.journey.typical).not.toContain("नमूना");
    const t = await runTurn({ sessionId: s, channel: "web", text: "kitna bacha hai, kis stage pe hai?", source: "browser" });
    expect(t.kind).toBe("follow_up");
    expect(t.text).toContain("महीने");
    expect(t.text).toContain(DURATION.hi.notPromise);
  });
});
