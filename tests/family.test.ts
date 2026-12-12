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

  it("on the web, a family reminder points to Telegram and sends nothing to a number", async () => {
    const s = await onPatnaCase();
    const ask = await runTurn({ sessionId: s, channel: "web", text: "meri beti ko bhi yaad dilao 98765 43210", source: "browser" });
    expect(ask.kind).toBe("connect_telegram");
    expect(ask.text).toBe(phrases("hi").connectTelegram);
    expect(await subscriptions.find("BRPT010012342023", "+919876543210")).toBeFalsy();
    expect((await outbox.list({ limit: 10 })).filter((o) => o.contact === "+919876543210")).toHaveLength(0);
  });

  it("on Telegram, a family reminder says reminders come to this chat", async () => {
    const tg = { sessionId: `tg-fam-${Math.random().toString(36).slice(2)}`, channel: "telegram" as const, phone: "tg:5550001" };
    await runTurn({ ...tg, text: "राम प्रसाद बनाम श्याम लाल पटना", lang: "hi" });
    await runTurn({ ...tg, action: "yes" });
    const r = await runTurn({ ...tg, text: "meri beti ko bhi yaad dilao", lang: "hi" });
    expect(r.kind).toBe("connect_telegram");
    expect(r.text).toBe(phrases("hi").familyOnTelegram);
    expect((await subscriptions.all()).filter((x) => x.relation === "family")).toHaveLength(0);
  });
});
