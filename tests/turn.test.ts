// Whole conversations through the turn service, with no API keys: browser
// speech text in, rules + templates + sample data, SQLite in memory.

import { beforeEach, describe, expect, it } from "vitest";
import { useMemoryDbForTests } from "@/platform/db";
import { runTurn } from "@/services/turn-service";
import { outbox, subscriptions } from "@/platform/repositories/outbox";
import { assist } from "@/platform/repositories/assist";
import { turns } from "@/platform/repositories/turns";

let n = 0;
const sid = () => `test-session-${++n}-${Date.now()}`;

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_/.test(k)) delete process.env[k];
  await useMemoryDbForTests();
});

describe("turn service (no keys)", () => {
  it("describe → confirm → yes → grounded answer with journey card", async () => {
    const s = sid();
    const t1 = await runTurn({ sessionId: s, channel: "web", text: "Mera Patna civil court mein zameen ka case hai, umm, Ram Prasad versus Shyam Lal", source: "browser" });
    expect(t1.kind).toBe("confirm");
    expect(t1.lang).toBe("hi");
    expect(t1.text).toContain("राम प्रसाद");
    expect(t1.speech.engine).toBe("browser");

    const t2 = await runTurn({ sessionId: s, channel: "web", text: "haan", source: "browser" });
    expect(t2.kind).toBe("answer");
    expect(t2.card?.cnr).toBe("BRPT010012342023");
    expect(t2.card?.journey.steps.length).toBe(8);
    expect(t2.card?.next?.daysAway).toBe(2);
    expect(t2.followUps?.length).toBeGreaterThan(2);
    expect(t2.meta.groundedBy).toBe("template");

    const t3 = await runTurn({ sessionId: s, channel: "web", text: "pichli baar kya hua?", source: "browser" });
    expect(t3.kind).toBe("follow_up");
    expect(t3.text).toContain("पिछली बार");

    const t4 = await runTurn({ sessionId: s, channel: "web", text: "kya main jeetunga?", source: "browser" });
    // Advice for the case's own stage, with the note that a free lawyer can check it.
    expect(t4.kind).toBe("advice");
    expect(t4.expectsReply).toBe(false);
    expect(t4.text).toContain("सलाह");
    // The general-advice note is a footnote under the reply, not in it.
    expect(t4.text).not.toContain("15100");
    expect(t4.footnote).toContain("15100");
  });

  it("finds a case from a spoken CNR, in English", async () => {
    const s = sid();
    const t = await runTurn({ sessionId: s, channel: "web", text: "My CNR number is B R P T zero one double zero one two three four two zero two three", source: "browser" });
    expect(t.kind).toBe("confirm");
    expect(t.lang).toBe("en");
    expect(t.confirm?.cnr).toBe("BRPT010012342023");
  });

  it("answers in Tamil, Bengali and Marathi", async () => {
    for (const [text, lang, cnr] of [
      ["என் வழக்கு சென்னை நீதிமன்றத்தில், முருகன் எதிர் செல்வி", "ta", "TNCH010023452021"],
      ["আমার মামলা কলকাতা কোর্টে, রফিক শেখ বনাম অঞ্জলি ঘোষ", "bn", "WBKO010056782022"],
      ["माझी केस पुणे कोर्टात आहे, सुनीता पवार विरुद्ध गणेश शिंदे", "mr", "MHPU030078902024"],
    ] as const) {
      const s = sid();
      const c = await runTurn({ sessionId: s, channel: "web", text, source: "browser" });
      expect(c.kind, text).toBe("confirm");
      expect(c.lang).toBe(lang);
      const a = await runTurn({ sessionId: s, channel: "web", action: "yes" });
      expect(a.kind).toBe("answer");
      expect(a.card?.cnr).toBe(cnr);
      expect(a.lang).toBe(lang);
    }
  });

  it("asks again on noise, then suggests a photo", async () => {
    const s = sid();
    expect((await runTurn({ sessionId: s, channel: "web", text: "...", source: "browser" })).kind).toBe("retry");
    const second = await runTurn({ sessionId: s, channel: "web", text: "", source: "browser" });
    expect(second.kind).toBe("retry");
    expect(second.text).toContain("फ़ोटो");
  });

  it("offers a volunteer after two misses and queues the request", async () => {
    const s = sid();
    // Not found: read back before keeping it as their own case.
    expect((await runTurn({ sessionId: s, channel: "web", text: "Govind Rao vs Lakshmi Bai, Nagpur", source: "browser" })).kind).toBe("keep_offer");
    const second = await runTurn({ sessionId: s, channel: "web", text: "Govind Rao ka case Nagpur court", source: "browser" });
    expect(second.kind).toBe("assist_offer");
    const third = await runTurn({ sessionId: s, channel: "web", text: "haan", source: "browser" });
    expect(third.kind).toBe("assist_queued");
    expect((await assist.list("open")).length).toBe(1);
  });

  it("subscribes a WhatsApp user automatically and queues a reminder", async () => {
    const s = sid();
    await runTurn({ sessionId: s, channel: "whatsapp", phone: "+919876543210", text: "Ram Prasad vs Shyam Lal Patna" });
    const a = await runTurn({ sessionId: s, channel: "whatsapp", phone: "+919876543210", text: "haan" });
    expect(a.kind).toBe("answer");
    expect(a.reminder?.hearingDate).toBe(a.card?.next?.date);
    // The reminder two days before, and the morning-of message.
    expect((await outbox.list({ cnr: "BRPT010012342023" })).length).toBe(2);
  });

  it("asks for a phone number on the web before setting a reminder", async () => {
    const s = sid();
    await runTurn({ sessionId: s, channel: "web", text: "Sita Devi vs Mohan Yadav, Purnia", source: "browser" });
    await runTurn({ sessionId: s, channel: "web", action: "yes" });
    expect((await runTurn({ sessionId: s, channel: "web", action: "remind" })).kind).toBe("ask_phone");
    const check = await runTurn({ sessionId: s, channel: "web", text: "nau aath saat chhah paanch chaar teen do ek zero", source: "browser" });
    expect(check.kind).toBe("confirm_phone");
    expect(check.text).toContain("98765 43210");
    const done = await runTurn({ sessionId: s, channel: "web", action: "yes" });
    expect(done.kind).toBe("reminder_set");
    expect(done.reminder).toBeDefined();
  });

  it("a misheard number can be said again, or turned down, before any reminder is set", async () => {
    const s = sid();
    await runTurn({ sessionId: s, channel: "web", text: "Sita Devi vs Mohan Yadav, Purnia", source: "browser" });
    await runTurn({ sessionId: s, channel: "web", action: "yes" });
    await runTurn({ sessionId: s, channel: "web", action: "remind" });
    await runTurn({ sessionId: s, channel: "web", text: "9876543211", source: "typed" });
    // A different number instead of yes: read that one back.
    const again = await runTurn({ sessionId: s, channel: "web", text: "9876543210", source: "typed" });
    expect(again.kind).toBe("confirm_phone");
    expect(again.text).toContain("98765 43210");
    // No: ask for the number again; nothing was set.
    expect((await runTurn({ sessionId: s, channel: "web", action: "no" })).kind).toBe("ask_phone");
    expect(await subscriptions.all()).toHaveLength(0);
  });

  it("logs every turn with timings", async () => {
    const s = sid();
    await runTurn({ sessionId: s, channel: "web", text: "namaste", source: "browser" });
    const log = await turns.list({ limit: 5 });
    expect(log[0].replyKind).toBe("greet");
    expect(typeof log[0].timings.total).toBe("number");
  });
});
