// More kinds of order, fewer needless "the order says more" notes, and the
// end of the photo conversation: the reminder offer and "no" to a paper's case.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/adapters";
import { readOrder, readOrderFully } from "@/core/orders/reader";
import { phrases } from "@/core/i18n/phrases";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { runTurn } from "@/services/turn-service";

const kinds = (text: string) => readOrder(text).map((p) => p.kind);

describe("more kinds of order", () => {
  it.each([
    ["Accused is convicted u/s 138 NI Act.", ["convicted"]],
    ["अभियुक्त को धारा 323 भा.दं.सं. के आरोप से दोषमुक्त किया जाता है।", ["acquitted"]],
    ["Prosecution has failed to prove its case. Accused stands acquitted.", ["acquitted"]],
    ["JC of the accused extended for 14 days.", ["custody_extended"]],
    ["अभियुक्त की न्यायिक अभिरक्षा 14 दिन के लिए बढ़ाई जाती है।", ["custody_extended"]],
    ["Following issues are framed.", ["issues_framed"]],
    ["WS filed on behalf of D1. Copy supplied.", ["reply_filed"]],
    ["प्रतिवादी की ओर से जवाबदावा प्रस्तुत किया गया।", ["reply_filed"]],
  ])("%s", (text, want) => {
    expect(kinds(text)).toEqual(want);
  });

  it("speaks the compensation the accused must pay", () => {
    expect(readOrder("The accused shall pay compensation of Rs. 4,50,000/- to the complainant.")).toEqual([{ kind: "compensation", amount: "4,50,000" }]);
  });

  it.each([
    "For framing of issues.",
    "WS not filed.",
    "Defendant to file WS.",
    "Issues were framed on 12.03.2024.",
    "Co-accused Ramesh was convicted earlier.",
    "प्रकरण वाद प्रश्न विरचित किए जाने हेतु नियत।",
  ])("does not claim it: %s", (text) => {
    expect(kinds(text)).toEqual([]);
  });
});

describe("the note that part of the order was left out", () => {
  it.each([
    "Accused present on bail with Ld. counsel. JC of the accused extended. Arguments heard in part. Put up on 12.03.2025.",
    "State v. Bunty Rathi & Anr. Both accused on bail with counsel. Issues framed.",
    "पुकार पर उभयपक्ष के विद्वान अधिवक्तागण उपस्थित। जवाबदावा प्रस्तुत किया गया। पत्रावली वास्ते वाद बिन्दु दिनांक 18.09.2024 को पेश हो।",
    "Bail application u/s 483 BNSS taken up. Considering the gravity of allegations, no ground is made out. Bail application rejected.",
    "Suit is hereby dismissed in default.",
  ])("is not given for routine lines: %s", (text) => {
    const r = readOrderFully(text, { dateKnown: true });
    expect(r.points.length).toBeGreaterThan(0);
    expect(r.left).toEqual([]);
  });

  it("is still given for a real deadline or condition", () => {
    expect(readOrderFully("Accused is convicted u/s 138 NI Act. He shall deposit the fine within 30 days.", { dateKnown: true }).more).toBe(true);
  });
});

describe("the end of the conversation", () => {
  beforeEach(async () => {
    for (const k of Object.keys(process.env)) if (/_API_KEY$/.test(k)) delete process.env[k];
    reloadConfig();
    await useMemoryDbForTests();
  });
  afterEach(() => vi.restoreAllMocks());

  it("offers the reminder on Telegram, and yes shows the Telegram link", async () => {
    await runTurn({ sessionId: "remind-offer-1", channel: "web", text: "Ram Prasad vs Shyam Lal Patna", lang: "en" });
    const answer = await runTurn({ sessionId: "remind-offer-1", channel: "web", action: "yes" });
    expect(answer.text.endsWith(phrases("en").remindOfferTelegram)).toBe(true);
    expect(answer.expectsReply).toBe(true);
    const yes = await runTurn({ sessionId: "remind-offer-1", channel: "web", text: "yes", lang: "en" });
    expect(yes.kind).toBe("connect_telegram");
    expect(yes.connectTelegram).toBe(true);
  });

  it("takes no for an answer, and a later yes is not a reminder", async () => {
    await runTurn({ sessionId: "remind-offer-2", channel: "web", text: "Ram Prasad vs Shyam Lal Patna", lang: "en" });
    await runTurn({ sessionId: "remind-offer-2", channel: "web", action: "yes" });
    expect((await runTurn({ sessionId: "remind-offer-2", channel: "web", text: "no", lang: "en" })).text).toBe(phrases("en").remindDeclined);
    expect((await runTurn({ sessionId: "remind-offer-2", channel: "web", text: "yes", lang: "en" })).kind).not.toBe("ask_phone");
  });

  it("does not offer when the number is known (WhatsApp, calls)", async () => {
    await runTurn({ sessionId: "remind-offer-3", channel: "whatsapp", phone: "+919876543210", text: "Ram Prasad vs Shyam Lal Patna", lang: "en" });
    const answer = await runTurn({ sessionId: "remind-offer-3", channel: "whatsapp", phone: "+919876543210", action: "yes" });
    expect(answer.text).not.toContain(phrases("en").remindOffer);
  });

  it("asks for the CNR when the case on the paper is not theirs", async () => {
    vi.spyOn(llm, "available").mockImplementation((job) => job === "photo");
    const t = await runTurn({ sessionId: "photo-no-1", channel: "web", action: "sample_order", lang: "en" });
    expect(t.confirm).toBeTruthy();
    const no = await runTurn({ sessionId: "photo-no-1", channel: "web", action: "no" });
    expect(no.text).toBe(phrases("en").noPhoto);
    // Without a photo, "no" still asks about the case.
    await runTurn({ sessionId: "photo-no-2", channel: "web", text: "Ram Prasad vs Shyam Lal Patna", lang: "en" });
    expect((await runTurn({ sessionId: "photo-no-2", channel: "web", action: "no" })).text).toBe(phrases("en").no);
  });
});
