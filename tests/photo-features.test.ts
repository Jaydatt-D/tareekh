// A photo does what a typed or spoken message does: it is remembered, so a
// later question is answered from the paper; "explain my order" works on a
// photographed order with no case open; a paper for the open case with a new
// date offers to note it; a picture that isn't a court paper is said to be
// so; and an order whose case can't be found says how to follow it.
// The models are stubbed: no API is called.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/adapters";
import { sampleCases } from "@/adapters/courts/sample-data";
import { PAPER_HOURS, paperFresh } from "@/core/dialogue/policy";
import { PHOTO_WORDS } from "@/core/i18n/photo-words";
import { LANG_CODES, type Session } from "@/core/domain/types";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { caseDiary } from "@/platform/repositories/case-diary";
import { sessions } from "@/platform/repositories/sessions";
import { runTurn } from "@/services/turn-service";

const photo = { data: Buffer.from("fake-jpeg"), mediaType: "image/jpeg" };
const ORDER = "Time allowed for W.S. subject to cost of Rs. 500/- to be paid to the plaintiff.";
const inDays = (n: number) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const known = () => sampleCases().find((c) => c.petitioners[0].name === "Ram Prasad")!;

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
});
afterEach(() => vi.restoreAllMocks());

/** The photo reader sees this paper (both reads agree). */
function reads(paper: object) {
  vi.spyOn(llm, "available").mockReturnValue(true);
  vi.spyOn(llm, "explain").mockResolvedValue(null);
  vi.spyOn(llm, "speak").mockResolvedValue(null);
  vi.spyOn(llm, "readNotice").mockResolvedValue({ legible: true, lang: "en", check: "agreed", ...paper } as never);
}
/** The conversation model hears this and drafts this reply. */
function hears(intent: string, reply?: string) {
  return vi.spyOn(llm, "converse").mockResolvedValue({ intent, slots: {}, lang: "en", confidence: 0.9, by: "llm", reply, guidance: false } as never);
}

describe("a picture that isn't a court paper", () => {
  it("says so in their language, and searches nothing", async () => {
    reads({ kind: "other" });
    const r = await runTurn({ sessionId: "photo-other-1", channel: "web", image: photo, lang: "en" });
    expect(r).toMatchObject({ kind: "photo_other", text: PHOTO_WORDS.en.notCourt });
  });
});

describe("an order whose case can't be found or kept", () => {
  it("is explained, and says how to follow the case", async () => {
    reads({ kind: "order", orderText: ORDER });
    const r = await runTurn({ sessionId: "photo-order-none", channel: "web", image: photo, lang: "en" });
    expect(r.kind).toBe("order_explained");
    expect(r.text).toContain(PHOTO_WORDS.en.orderNoCase);
  });
});

describe("the paper is remembered for what they ask next", () => {
  it("'explain my order' explains the photographed order, with no case open", async () => {
    reads({ kind: "order", orderText: ORDER });
    await runTurn({ sessionId: "photo-explain-1", channel: "web", image: photo, lang: "en" });
    const r = await runTurn({ sessionId: "photo-explain-1", channel: "web", text: "explain my order", source: "typed", lang: "en" });
    expect(r.kind).toBe("order_explained");
    expect(r.orderText).toBe(ORDER);
  });

  it("a notice is kept as their case after a yes, and its date answers 'when is my date?'", async () => {
    const date = inDays(12);
    reads({ kind: "notice", petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi", court: "Civil Court, Gaya", nextDate: date });
    const asked = await runTurn({ sessionId: "photo-ask-1", channel: "web", image: photo, lang: "en" });
    expect(asked.kind).toBe("keep_offer");
    vi.spyOn(llm, "available").mockReturnValue(false);
    const kept = await runTurn({ sessionId: "photo-ask-1", channel: "web", text: "yes", source: "typed", lang: "en" });
    expect(kept.text).toContain("Zoya Fernandes vs Iqbal Qureshi");
    const r = await runTurn({ sessionId: "photo-ask-1", channel: "web", text: "next date?", source: "typed", lang: "en" });
    const said = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date(`${date}T12:00:00+05:30`));
    expect(r.card?.next?.date ?? r.text).toMatch(new RegExp(`${date}|${said}`));
  });

  it("an order with nothing to keep it by: a question is answered by the model from the order's words", async () => {
    reads({ kind: "order", orderText: ORDER });
    await runTurn({ sessionId: "photo-ask-2", channel: "web", image: photo, lang: "en" });
    const converse = hears("other", "The order says the cost of Rs. 500 must be paid to the plaintiff.");
    const r = await runTurn({ sessionId: "photo-ask-2", channel: "web", text: "how much do I have to pay?", source: "typed", lang: "en" });
    expect(converse).toHaveBeenCalled();
    const facts = converse.mock.calls[0][0].facts ?? [];
    expect(facts.find((f) => f.key === "paper_order_text")?.spoken).toBe(ORDER);
    expect(r.kind).toBe("paper_answer");
    expect(r.text).toContain("500");
  });

  it("a made-up amount is not let through: the paper is read back instead", async () => {
    reads({ kind: "order", orderText: ORDER, court: "Civil Court, Gaya" });
    await runTurn({ sessionId: "photo-ask-3", channel: "web", image: photo, lang: "en" });
    hears("other", "You have to pay Rs. 9000 by 3 March.");
    const r = await runTurn({ sessionId: "photo-ask-3", channel: "web", text: "how much do I have to pay?", source: "typed", lang: "en" });
    expect(r.kind).toBe("paper_answer");
    expect(r.text).not.toContain("9000");
    expect(r.text).toBe(PHOTO_WORDS.en.paperSays("Civil Court, Gaya"));
  });

  it("is forgotten after a few hours", () => {
    const at = (h: number) => ({ paper: { at: new Date(Date.now() - h * 3_600_000).toISOString() } }) as Session;
    expect(paperFresh(at(1))).toBeTruthy();
    expect(paperFresh(at(PAPER_HOURS + 0.1))).toBeUndefined();
  });
});

describe("a paper for the case they have open", () => {
  it("with a new date: offers to note it, and yes saves it to their case", async () => {
    const c = known();
    const sid = "photo-update-session";
    // Open the case first, as a person would ("my CNR is …", yes).
    vi.spyOn(llm, "available").mockReturnValue(false);
    await runTurn({ sessionId: sid, channel: "web", text: c.cnr, source: "typed", lang: "en" });
    await runTurn({ sessionId: sid, channel: "web", text: "yes", source: "typed", lang: "en" });
    expect((await sessions.get(sid))?.lastCnr).toBe(c.cnr);

    const date = inDays(40);
    reads({ kind: "notice", cnr: c.cnr, petitioner: c.petitioners[0].name, respondent: c.respondents[0].name, nextDate: date });
    const r = await runTurn({ sessionId: sid, channel: "web", image: photo, lang: "en" });
    expect(r.kind).toBe("diary_confirm");
    expect(r.text).toContain(PHOTO_WORDS.en.newDateOnPaper);
    expect((await sessions.get(sid))?.stage).toBe("diary_offer");

    vi.spyOn(llm, "available").mockReturnValue(false);
    await runTurn({ sessionId: sid, channel: "web", text: "yes", source: "typed", lang: "en" });
    const saved = await caseDiary.list(sid, c.cnr);
    expect(saved.some((e) => e.nextDate === date)).toBe(true);
  });

  it("someone else's case number on the paper: no update is offered", async () => {
    const c = known();
    const sid = "photo-update-other";
    vi.spyOn(llm, "available").mockReturnValue(false);
    await runTurn({ sessionId: sid, channel: "web", text: c.cnr, source: "typed", lang: "en" });
    await runTurn({ sessionId: sid, channel: "web", text: "yes", source: "typed", lang: "en" });
    const other = sampleCases().find((x) => x.cnr !== c.cnr)!;
    reads({ kind: "notice", cnr: other.cnr, petitioner: other.petitioners[0].name, respondent: other.respondents[0].name, nextDate: inDays(40) });
    const r = await runTurn({ sessionId: sid, channel: "web", image: photo, lang: "en" });
    expect(r.kind).not.toBe("diary_confirm");
  });
});

describe("the words", () => {
  it("are written for every language", () => {
    for (const l of LANG_CODES) {
      const w = PHOTO_WORDS[l];
      for (const s of [w.notCourt, w.orderNoCase, w.newDateOnPaper, w.paperSays("X"), w.keepOffer("X")]) expect(s.trim().length, l).toBeGreaterThan(5);
    }
  });
});

describe("'explain my order' after another case is opened", () => {
  it("explains that case's order, not the photographed one", async () => {
    reads({ kind: "order", orderText: ORDER });
    await runTurn({ sessionId: "photo-then-case", channel: "web", image: photo, lang: "en" });
    vi.spyOn(llm, "available").mockReturnValue(false);
    const c = known();
    await runTurn({ sessionId: "photo-then-case", channel: "web", text: c.cnr, source: "typed", lang: "en" });
    await runTurn({ sessionId: "photo-then-case", channel: "web", text: "yes", source: "typed", lang: "en" });
    const r = await runTurn({ sessionId: "photo-then-case", channel: "web", text: "explain my order", source: "typed", lang: "en" });
    expect(r.kind).toBe("order_explained");
    expect(r.orderText).not.toBe(ORDER);
  });
});
