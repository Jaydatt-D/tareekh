// Reminders for a family member: a son or daughter signs up for a parent's
// case, by voice or on the case page, and gets a message that names the case.

import { beforeEach, describe, expect, it } from "vitest";
import { LANG_CODES } from "@/core/domain/types";
import { understandByRules } from "@/core/nlu/rules";
import { phrases } from "@/core/i18n/phrases";
import { ui } from "@/core/i18n/ui";
import { composeReminder } from "@/core/grounding/templates";
import { sampleCases } from "@/adapters/courts/sample-data";
import { useMemoryDbForTests } from "@/platform/db";
import { outbox, subscriptions } from "@/platform/repositories/outbox";
import { runTurn } from "@/services/turn-service";

const patna = () => sampleCases().find((c) => c.cnr === "BRPT010012342023")!;

describe("family words", () => {
  it("'mere bete ko bhi yaad dilao' is a reminder for family", () => {
    const u = understandByRules("mere bete ko bhi yaad dilao", "idle", "hi");
    expect(u.intent).toBe("remind");
    expect(u.slots.forFamily).toBe(true);
  });

  it("'family court' is a court, not a relative", () => {
    expect(understandByRules("Purnia family court wala case yaad dilao", "idle", "hi").slots.forFamily).toBeUndefined();
  });

  it("every language has the family phrases and the form label", () => {
    for (const lang of LANG_CODES) {
      const p = phrases(lang);
      expect(p.askFamilyPhone.length, lang).toBeGreaterThan(10);
      expect(p.familySet("x")).toContain("x");
      expect(ui(lang).forFamily.length).toBeGreaterThan(5);
    }
  });

  it("a family member's reminder names the case", () => {
    const text = composeReminder(patna(), "hi", "family");
    expect(text).toContain("राम प्रसाद");
    expect(text).toContain("श्याम लाल");
    expect(composeReminder(patna(), "hi", "self")).not.toContain("राम प्रसाद");
  });
});

describe("family reminder by voice (no keys)", () => {
  beforeEach(async () => {
    for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_/.test(k)) delete process.env[k];
    await useMemoryDbForTests();
  });

  async function onPatnaCase() {
    const s = `family-${Math.random()}`;
    await runTurn({ sessionId: s, channel: "web", text: "Ram Prasad versus Shyam Lal, Patna", source: "browser" });
    await runTurn({ sessionId: s, channel: "web", text: "haan", source: "browser" });
    return s;
  }

  it("asks for the family member's number, then signs them up as family", async () => {
    const s = await onPatnaCase();
    const ask = await runTurn({ sessionId: s, channel: "web", text: "meri beti ko bhi yaad dilao", source: "browser" });
    expect(ask.kind).toBe("ask_phone");
    expect(ask.text).toBe(phrases("hi").askFamilyPhone);

    // The number is read back before anything is sent to it.
    const check = await runTurn({ sessionId: s, channel: "web", text: "98765 43210", source: "browser" });
    expect(check.kind).toBe("confirm_phone");
    expect(check.text).toBe(phrases("hi").phoneReadBack("98765 43210"));
    expect(await subscriptions.find("BRPT010012342023", "+919876543210")).toBeFalsy();
    const done = await runTurn({ sessionId: s, channel: "web", text: "haan", source: "browser" });
    expect(done.kind).toBe("reminder_set");
    expect(done.text).toContain("परिवार");
    const sub = await subscriptions.find("BRPT010012342023", "+919876543210");
    expect(sub?.relation).toBe("family");
    // Both the reminder and the morning-of message name the case.
    const queued = (await outbox.list({ limit: 10 })).filter((o) => o.contact === "+919876543210");
    expect(queued.length).toBe(2);
    for (const q of queued) expect(q.text).toContain("राम प्रसाद");
  });

  it("a family member's number is not kept as the person's own", async () => {
    const s = await onPatnaCase();
    await runTurn({ sessionId: s, channel: "web", text: "mere bete ko bhi yaad dilao 9876543210", source: "browser" });
    // Asking for their own reminder now must ask for their number, not reuse the son's.
    const own = await runTurn({ sessionId: s, channel: "web", text: "mujhe bhi yaad dilao", source: "browser" });
    expect(own.kind).toBe("ask_phone");
    expect(own.text).toBe(phrases("hi").askPhone);
  });
});
