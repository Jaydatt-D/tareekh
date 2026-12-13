// A photographed order leads to its case, partial explanations say so, and
// long replies are voiced in two parts.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm, speech } from "@/adapters";
import { POST as turnRoute } from "@/app/api/v1/turn/route";
import { composeOrderText } from "@/core/grounding/templates";
import { LANG_CODES } from "@/core/domain/types";
import { ORDER_PHRASES } from "@/core/orders/phrases";
import { phrases } from "@/core/i18n/phrases";
import { readOrder, readOrderFully } from "@/core/orders/reader";
import { splitForSpeech } from "@/core/speech/parts";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { sampleCases } from "@/adapters/courts/sample-data";
import { runTurn } from "@/services/turn-service";
import { signedIn } from "./support/sign-in";

const photo = { data: Buffer.from("fake-jpeg"), mediaType: "image/jpeg" };
const ORDER = "Time allowed for W.S. subject to cost of Rs. 500/- to be paid to the plaintiff.";
const known = () => sampleCases().find((c) => c.petitioners[0].name === "Ram Prasad")!;

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
});
afterEach(() => vi.restoreAllMocks());

describe("a photographed order", () => {
  const send = (reading: object, sessionId: string) => {
    vi.spyOn(llm, "available").mockReturnValue(true);
    vi.spyOn(llm, "explain").mockResolvedValue(null);
    vi.spyOn(llm, "readNotice").mockResolvedValue({ legible: true, kind: "order", orderText: ORDER, lang: "en", ...reading } as never);
    return runTurn({ sessionId, channel: "web", image: photo, lang: "en" });
  };

  it("asks whether the printed case is theirs, and yes gives the case", async () => {
    const t = await send({ cnr: known().cnr }, "photo-case-0001");
    expect(t).toMatchObject({ kind: "order_explained", expectsReply: true, orderText: ORDER });
    expect(t.text).toContain("₹500");
    expect(t.text).toContain("Is this your case: Ram Prasad");
    expect(t.confirm?.cnr).toBe(known().cnr);
    const yes = await runTurn({ sessionId: "photo-case-0001", channel: "web", action: "yes" });
    expect(yes.kind).toBe("answer");
    expect(yes.card?.cnr).toBe(known().cnr);
  });

  it("a 'no' after a confirmed photo case is a plain no, not 'read out the CNR'", async () => {
    await send({ cnr: known().cnr }, "photo-case-0004");
    await runTurn({ sessionId: "photo-case-0004", channel: "web", action: "yes" });
    // The reminder offer is answered (declined), so the question is not "left open".
    await runTurn({ sessionId: "photo-case-0004", channel: "web", action: "no" });
    vi.restoreAllMocks();
    reloadConfig();
    const advice = await runTurn({ sessionId: "photo-case-0004", channel: "web", text: "should I hire a new lawyer?", lang: "en" });
    expect(advice.kind).toBe("advice");
    expect(advice.text).toContain("My advice at this stage:");
    const no = await runTurn({ sessionId: "photo-case-0004", channel: "web", action: "no" });
    expect(no.text).not.toBe(phrases("en").noPhoto);
  });

  it("uses both names when no CNR was read", async () => {
    const t = await send({ petitioner: "Ram Prasad", respondent: "Shyam Lal", district: "Patna" }, "photo-case-0002");
    expect(t.confirm?.cnr).toBe(known().cnr);
  });

  it("never swaps in another case of the same people when the CNR is not known", async () => {
    const t = await send({ cnr: "BRPT010999992021", petitioner: "Ram Prasad", respondent: "Shyam Lal", district: "Patna" }, "photo-case-0003");
    expect(t.confirm).toBeUndefined();
    expect(t.text).toContain("₹500");
    // Not another case: their own, offered to be added as printed.
    expect(t.expectsReply).toBe(true);
    expect(t.text).toContain("Ram Prasad vs Shyam Lal");
  });

  it("an order of a case Tareekh doesn't know: offers to add it, and yes adds it to My cases", async () => {
    const { owner } = await signedIn("photo-order-new");
    const t = await send({ petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi", court: "Civil Court Pune", nextDate: "2027-01-19", check: "agreed" }, owner);
    expect(t).toMatchObject({ kind: "order_explained", expectsReply: true });
    expect(t.text).toContain("₹500");
    expect(t.text).toContain("Zoya Fernandes vs Iqbal Qureshi");
    const yes = await runTurn({ sessionId: owner, channel: "web", action: "yes" });
    expect(yes.kind).toBe("case_saved");
    const { caseFile } = await import("@/platform/repositories/case-file");
    expect(await caseFile.list(owner)).toEqual([expect.objectContaining({ title: "Zoya Fernandes vs Iqbal Qureshi", nextDate: "2027-01-19" })]);
  });

  it("an order whose CNR is someone else's case: offers to add theirs without that CNR", async () => {
    const { owner } = await signedIn("photo-order-wrong");
    const t = await send({ cnr: known().cnr, petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi" }, owner);
    expect(t.confirm).toBeUndefined();
    expect(t.text).toContain("Zoya Fernandes vs Iqbal Qureshi");
    expect((await runTurn({ sessionId: owner, channel: "web", action: "yes" })).kind).toBe("case_saved");
    const { caseFile } = await import("@/platform/repositories/case-file");
    const [c] = await caseFile.list(owner);
    expect(c.cnr).not.toBe(known().cnr);
  });
});

describe("what the Order Reader leaves out", () => {
  it("says so in every language", () => {
    const text = "The matter is referred to the Mediation Centre. Parties to appear there on Monday.";
    for (const lang of LANG_CODES) {
      const out = composeOrderText(text, lang).text;
      const o = ORDER_PHRASES[lang as keyof typeof ORDER_PHRASES] ?? ORDER_PHRASES.en;
      expect(out).toContain(o.mediation);
      expect(out).toContain(o.more);
    }
  });

  it("does not say so when everything was explained", () => {
    expect(readOrderFully(`Heard. ${ORDER}`).more).toBe(false);
  });

  it.each([
    ["Bail application rejected.", ["bail_refused"]],
    ["जमानत याचिका खारिज की जाती है।", ["bail_refused"]],
    ["NBW issued earlier is cancelled.", ["warrant_recalled"]],
    ["Application for amendment is dismissed.", ["application_rejected"]],
    ["Plaintiff seeks time to file reply. Prayer for time rejected.", []],
    ["Plaintiff seeks time to file reply. Time allowed.", ["time_more"]],
    ["Defendant to lead evidence on next date.", ["evidence_other"]],
  ])("%s", (text, kinds) => {
    expect(readOrder(text).map((p) => p.kind)).toEqual(kinds);
  });

  it.each([
    ["Remaining arrears of Rs. 48,000/- be paid by the next date, otherwise warrants of arrest shall be issued.", "a threat"],
    ["Ld. counsel for complainant prays that NBWs be issued.", "a request"],
    ["Matter was reserved for judgment for today. The matter is de-reserved.", "undone"],
    ["A co-accused who was earlier enlarged on bail is absconding.", "about someone else"],
    ["सह-अभियुक्त की जमानत स्वीकार हो चुकी है।", "about someone else"],
    ["प्रतिवादी को जवाब प्रस्तुत करने हेतु पूर्व में चार अवसर दिया जा चुका है।", "the past"],
    ["Process fee not filed, hence summons could not be issued to the defendants.", "did not happen"],
    ["आवेदिका द्वारा 12,000/- रुपये प्रतिमाह भरण-पोषण दिलाए जाने का आवेदन प्रस्तुत किया गया था।", "a request"],
  ])("does not speak as decided: %s (%s)", (text) => {
    expect(readOrderFully(text)).toMatchObject({ points: [], more: true });
  });

  it("knows वादी from प्रतिवादी", () => {
    expect(readOrder("हर्जाना ₹500 प्रतिवादी को देय।")[0]).toMatchObject({ amount: "500", payee: "other" });
    expect(readOrder("हर्जाना ₹500 वादी को देय।")[0]).toMatchObject({ amount: "500", payee: "filer" });
  });
});

describe("speaking in two parts", () => {
  it("splits after the first real sentence and loses no words", () => {
    const text = "Your next date is Monday, 14 December. Please reach the court by ten in the morning with your papers.";
    const parts = splitForSpeech(text)!;
    expect(parts[0]).toBe("Your next date is Monday, 14 December.");
    expect(parts.join(" ")).toBe(text);
    expect(splitForSpeech("Short. Reply.")).toBeNull();
    expect(splitForSpeech("This is the case of Shri T. S. Raman in the court at Chennai city")).toBeNull();
  });

  const post = async (headers: Record<string, string>) => {
    const { owner, cookie } = await signedIn(`parts-${crypto.randomUUID().slice(0, 8)}`);
    await runTurn({ sessionId: owner, channel: "web", text: "Ram Prasad vs Shyam Lal Patna", lang: "en" });
    const form = new FormData();
    // "Yes" said into the mic: a spoken reply (a tapped Yes is answered in text).
    form.set("text", "yes");
    form.set("source", "browser");
    return turnRoute(new Request("http://x/api/v1/turn", { method: "POST", body: form, headers: { ...headers, cookie } }), {});
  };

  it("streams the turn first, then where the rest is", async () => {
    vi.spyOn(speech, "serverTtsAvailable").mockReturnValue(true);
    const made = vi.spyOn(speech, "synthesize").mockImplementation(async (text) => ({ id: "a", url: `/api/audio/${text.length}`, provider: "x", cached: false, ms: 1 }));
    const lines = (await (await post({ accept: "application/x-ndjson" })).text()).trim().split("\n").map((l) => JSON.parse(l));
    const rest = lines[0].speech.restText as string;
    expect(rest).toBeTruthy();
    expect(lines[0].text.endsWith(rest)).toBe(true);
    expect(lines[1]).toEqual({ restUrl: `/api/audio/${rest.length}` });

    // Anyone who did not ask for parts still gets the whole reply as one audio.
    made.mockClear();
    const plain = await (await post({})).json();
    expect(plain.speech.restText).toBeUndefined();
    expect(made).toHaveBeenCalledTimes(1);
    expect(made.mock.calls[0][0]).toBe(plain.text);
  });
});
