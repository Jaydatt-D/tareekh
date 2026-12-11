// The words of every reply come from the model: call 1's own reply when the
// app adds nothing new, call 2 (speak) when it found something. The template
// is what is sent when the model can't.

import { afterEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/adapters";
import { capWords, wordsFor } from "@/services/reply-words";

const base = { lang: "en" as const, langPinned: false, message: "hello", history: [], spentMs: 500 };
const draft = (kind: string, text: string) => ({ kind, text, expectsReply: false }) as never;

afterEach(() => vi.restoreAllMocks());

describe("wordsFor", () => {
  it("uses call 1's reply when the app adds no new facts", async () => {
    vi.spyOn(llm, "available").mockReturnValue(true);
    const speak = vi.spyOn(llm, "speak");
    const out = await wordsFor(draft("advice", "For free legal help, call 15100."), { ...base, drafted: { reply: "Nobody can say who will win.", guidance: true } });
    expect(out.text.startsWith("Nobody can say who will win.")).toBe(true);
    expect(out.by).toBe("model");
    expect(speak).not.toHaveBeenCalled();
  });

  it("asks call 2 to word an answer, with the template and the case facts", async () => {
    vi.spyOn(llm, "available").mockReturnValue(true);
    const speak = vi.spyOn(llm, "speak").mockResolvedValue({ text: "Your next date is 13 December, a Sunday." });
    const facts = [{ key: "next_date", spoken: "13 December 2026" }];
    const out = await wordsFor(draft("answer", "Your next date is 13 December, Sunday, at Patna civil court."), { ...base, drafted: { reply: "Let me check.", guidance: false }, facts });
    expect(speak).toHaveBeenCalledWith(expect.objectContaining({ draft: "Your next date is 13 December, Sunday, at Patna civil court.", facts }));
    expect(out).toMatchObject({ text: "Your next date is 13 December, a Sunday.", by: "model" });
  });

  it("words a button tap's reply too (no call 1)", async () => {
    vi.spyOn(llm, "available").mockReturnValue(true);
    vi.spyOn(llm, "speak").mockResolvedValue({ text: "Is this your case: Ram Prasad and Shyam Lal, Patna civil court?" });
    const out = await wordsFor(draft("confirm", "Is this your case: Ram Prasad versus Shyam Lal, Patna civil court?"), { ...base, drafted: null });
    expect(out.by).toBe("model");
  });

  it("keeps the template when the model is off", async () => {
    vi.spyOn(llm, "available").mockReturnValue(false);
    const out = await wordsFor(draft("answer", "Your next date is 13 December."), { ...base, drafted: null });
    expect(out).toEqual({ text: "Your next date is 13 December.", by: "template" });
  });

  it("keeps the template when call 1 already used most of the time", async () => {
    vi.spyOn(llm, "available").mockReturnValue(true);
    const speak = vi.spyOn(llm, "speak");
    const out = await wordsFor(draft("answer", "Your next date is 13 December."), { ...base, drafted: null, spentMs: 7_000 });
    expect(speak).not.toHaveBeenCalled();
    expect(out.by).toBe("template");
  });

  it("never rewords an explained court order (the Order Reader's words stand)", async () => {
    vi.spyOn(llm, "available").mockReturnValue(true);
    const speak = vi.spyOn(llm, "speak");
    const out = await wordsFor(draft("order_explained", "The court allowed time; ₹500 to be paid to the plaintiff."), { ...base, drafted: null });
    expect(speak).not.toHaveBeenCalled();
    expect(out.by).toBe("template");
  });
});

describe("capWords", () => {
  it("cuts a long reply at the last sentence end before 450 characters", () => {
    const s = "This sentence is forty characters long. ".repeat(15).trim();
    const out = capWords(s);
    expect(out.length).toBeLessThanOrEqual(450);
    expect(out.endsWith(".")).toBe(true);
  });
  it("leaves a short reply alone", () => expect(capWords("Hi there.")).toBe("Hi there."));
});
