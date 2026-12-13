// General questions get the model's own answer, not a fixed sentence: small
// talk, "what is bail?", advice. General facts may carry numbers (Section
// 138, two years); a date, a case number, a named judge or a prediction still
// sends it back. Questions about the case record keep the strict check.
// The model is stubbed: no API is called.

import { afterEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/adapters";
import { checkGeneral } from "@/core/grounding/guard";
import { wordsFor } from "@/services/reply-words";

const facts = [{ key: "next_date", spoken: "13 December 2026 (Sunday)" }];
const base = { lang: "en" as const, langPinned: true, history: [], spentMs: 500, facts, message: "what is the punishment for cheque bounce?" };
const draft = (kind: string, text: string) => ({ kind, text, expectsReply: false }) as never;

afterEach(() => vi.restoreAllMocks());

describe("checkGeneral", () => {
  it("lets general legal facts through, numbers and all", () => {
    expect(checkGeneral("Under Section 138 of the Negotiable Instruments Act, a bounced cheque can mean up to 2 years in jail or a fine of up to twice the amount.", []).ok).toBe(true);
    expect(checkGeneral("Bail is when the court lets an accused person stay out of jail while the case goes on, often with a bond of ₹10,000.", []).ok).toBe(true);
  });

  it("still stops what could pass for their own case", () => {
    expect(checkGeneral("Your next hearing is on 20 December.", facts.map((f) => f.spoken)).ok).toBe(false);
    expect(checkGeneral("Your case number is MHPU020050242021.", []).ok).toBe(false);
    expect(checkGeneral("Judge Sharma will hear it on Monday.", []).ok).toBe(false);
    expect(checkGeneral("You will win this case.", []).ok).toBe(false);
  });
});

describe("whose words", () => {
  it("a general question: the model's own answer, not the fixed sentence", async () => {
    const speak = vi.spyOn(llm, "speak");
    const answer = "A cheque bounce case is under Section 138: the court can order up to 2 years in jail or a fine. A free lawyer on 15100 can tell you more.";
    const w = await wordsFor(draft("help", "Is there anything else I can help you with?"), { ...base, drafted: { reply: answer, guidance: true } });
    expect(w.by).toBe("model");
    expect(w.text).toContain("Section 138");
    expect(speak).not.toHaveBeenCalled();
  });

  it("small talk and advice too", async () => {
    for (const kind of ["greet", "about", "advice", "legal_help"]) {
      const w = await wordsFor(draft(kind, "fixed sentence"), { ...base, drafted: { reply: "Courts in India hear about 4 crore cases a year; yours is one of them, and I'll keep track of it with you.", guidance: false } });
      expect(w.by, kind).toBe("model");
    }
  });

  it("a made-up date in a general answer falls back", async () => {
    vi.spyOn(llm, "available").mockReturnValue(false);
    const w = await wordsFor(draft("help", "Is there anything else I can help you with?"), { ...base, drafted: { reply: "Your hearing is on 20 December.", guidance: false } });
    expect(w).toMatchObject({ by: "template", text: "Is there anything else I can help you with?" });
  });

  it("an answer from the record keeps the strict check", async () => {
    vi.spyOn(llm, "available").mockReturnValue(false);
    const w = await wordsFor(draft("follow_up", "Your next date is 13 December."), { ...base, drafted: { reply: "Your next date is 13 December, and these cases take 2 years.", guidance: false } });
    expect(w.by).toBe("template");
  });
});

describe("the model reads every message; only exact input skips it", () => {
  it("decides by the rules' match", async () => {
    const { rulesMatched } = await import("@/services/turn-service");
    const { understandByRules } = await import("@/core/nlu/rules");
    const idle = { stage: "idle", lang: "en", turnCount: 2 } as never;
    const known = (t: string, session = idle, stage: "idle" | "confirm" = "idle") => rulesMatched(understandByRules(t, stage, "en"), t, session);
    for (const t of ["DLHC010012342024"]) expect(known(t), t).toBe(true);
    expect(known("yes", { stage: "confirm", lang: "en", turnCount: 2, pendingCnr: "DLHC010012342024" } as never, "confirm")).toBe(true);
    for (const t of ["reminder band karo", "what is bail?", "hello", "thank you", "I need a lawyer", "who is the prime minister", "ab ye reminder wagairah nahi chahiye mujhe", "what does affidavit mean"]) expect(known(t), t).toBe(false);
  });

  it("a keyword inside their own question is not the plain ask: the model answers it", async () => {
    const { rulesMatched } = await import("@/services/turn-service");
    const { understandByRules } = await import("@/core/nlu/rules");
    const session = { stage: "idle", lang: "en", turnCount: 2 } as never;
    const known = (t: string) => rulesMatched(understandByRules(t, "idle", "en"), t, session);
    for (const t of ["I meant the extra evidence in my next hearing.", "Can I present the witnesses in the next hearing?", "Can I bring my own witnesses?", "what if I miss the next hearing?", "kya main agli tareekh pe gawah la sakta hoon"]) expect(known(t), t).toBe(false);
    // Plain asks too: the model reads them first (the rules answer when it is down).
    for (const t of ["When is my next hearing?", "when is the next hearing", "next date?", "agli tareekh kab hai", "what happened last time", "when will my next hearing be"]) expect(known(t), t).toBe(false);
  });
});
