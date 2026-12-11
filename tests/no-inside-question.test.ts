// A "nahi" later in a question is not an answer to the reminder offer.

import { describe, expect, it } from "vitest";
import { understandByRules } from "@/core/nlu/rules";

describe("a 'nahi' inside a question is not a reply", () => {
  it("after a reminder offer, a long question with 'nahi' in it is the question", () => {
    expect(understandByRules("मैं बीमार था इसलिए पिछली पेशी पे जा नहीं पाया, उस दिन जज साहब के सामने क्या-क्या हुआ", "remind_offer", "hi").intent).toBe("ask_last");
    expect(understandByRules("pichhli peshi pe main ja nahi paya, us din kya hua", "remind_offer", "hi").intent).toBe("ask_last");
  });
  it("a reply that starts with no is still a no, with its correction", () => {
    expect(understandByRules("nahi, Purnia wala case hai mera", "confirm", "hi").intent).toBe("no");
    expect(understandByRules("नहीं", "remind_offer", "hi").intent).toBe("no");
  });
});
