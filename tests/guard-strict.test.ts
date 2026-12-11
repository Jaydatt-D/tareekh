// The Fact Guard on a model's reply: wrong dates made of real parts, months
// and predictions in every language, and names, courts or weekdays that are
// not in the record are all caught; honest replies still pass.

import { describe, expect, it } from "vitest";
import { checkReply } from "@/core/grounding/guard";

const record = ["Next date 13 December, Sunday, at Patna civil court. Last date 20 January.", "Ram Prasad – Shyam Lal"];

describe("Fact Guard on model replies", () => {
  it("passes a reply that keeps to the record", () => {
    expect(checkReply("Your next hearing is on 13 December, Sunday, at Patna civil court.", record).ok).toBe(true);
    expect(checkReply("The judge may decide on 13 December.", record).ok).toBe(true);
    expect(checkReply("Ram Prasad's case is at the civil court.", record).ok).toBe(true);
  });

  it("does not read a word as a month inside a longer word", () => {
    // Marathi "मे" (May) is not the "मे" inside Hindi "में".
    expect(checkReply("आपकी अगली तारीख़ 13 दिसंबर है, पटना सिविल कोर्ट में।", ["अगली तारीख़ 13 दिसंबर, पटना सिविल कोर्ट"]).ok).toBe(true);
  });

  it("rejects a real day with a real month that make a wrong date", () => {
    expect(checkReply("Your next hearing is on 20 December.", record).reasons.join()).toContain("date 20-12");
  });

  it("knows months in every language, with or without digits", () => {
    expect(checkReply("అది 13 జనవరి న.", ["Next date 13 December"]).ok).toBe(false);
    expect(checkReply("ਅਗਲੀ ਤਾਰੀਖ਼ 13 ਜਨਵਰੀ ਹੈ", ["Next date 13 December"]).ok).toBe(false);
    expect(checkReply("अगली तारीख़ बीस जनवरी है", ["Next date 13 December"]).ok).toBe(false);
  });

  it("rejects names, courts and weekdays that are not in the record", () => {
    expect(checkReply("before Judge Sharma at Saket court, on Monday", record).reasons).toHaveLength(3);
  });

  it("rejects predictions in the five newer languages", () => {
    for (const t of ["మీరు గెలుస్తారు", "તમે જીતી જશો", "ನೀವು ಗೆಲ್ಲುತ್ತೀರಿ", "നിങ്ങൾ ജയിക്കും", "ਤੁਸੀਂ ਜਿੱਤ ਜਾਓਗੇ"]) expect(checkReply(t, record).ok).toBe(false);
  });
});
