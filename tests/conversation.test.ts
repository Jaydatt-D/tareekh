import { beforeEach, describe, expect, it } from "vitest";
import os from "node:os";
import path from "node:path";

process.env.DATA_DIR = path.join(os.tmpdir(), `tareekh-test-${process.pid}`);
delete process.env.ANTHROPIC_API_KEY;
delete process.env.TWILIO_ACCOUNT_SID;

const { handleTurn, newSession } = await import("@/server/conversation/conversation");
const { db } = await import("@/server/data/db");
const { findCnr, findPhone, completeCnr } = await import("@/server/conversation/match");
const { detectLangFromText } = await import("@/lib/i18n/languages");
const { reminderTime } = await import("@/server/reminders");

beforeEach(() => db.reset());

describe("spoken CNR numbers", () => {
  it("reads letters and digit words", () => {
    expect(findCnr("My CNR number is B R P T 0 1 0 0 1 2 3 4 2 0 2 3").cnr).toBe("BRPT010012342023");
    expect(findCnr("B for Bombay R P T zero one double zero one two three four 2023").cnr).toBe("BRPT010012342023");
    expect(findCnr("बी आर पी टी").cnr).toBeUndefined();
  });
  it("keeps a partial number and completes it", () => {
    const partial = findCnr("BRPT 0100 1234").partial;
    expect(partial).toBe("BRPT01001234");
    expect(completeCnr(partial!, "2 0 2 3").cnr).toBe("BRPT010012342023");
  });
  it("reads a mobile number", () => {
    expect(findPhone("mera number hai 98765 43210")).toBe("+919876543210");
    expect(findPhone("nau aath saat chhah paanch chaar teen do ek zero")).toBe("+919876543210");
  });
});

describe("language detection", () => {
  it("detects scripts and Hinglish", () => {
    expect(detectLangFromText("Mera case Patna mein hai")).toBe("hi");
    expect(detectLangFromText("என் வழக்கு")).toBe("ta");
    expect(detectLangFromText("আমার মামলা")).toBe("bn");
    expect(detectLangFromText("माझी केस पुणे कोर्टात आहे")).toBe("mr");
    expect(detectLangFromText("My case is in Patna")).toBe("en");
  });
});

describe("conversation without any API keys", () => {
  it("runs describe -> confirm -> answer in Hinglish", async () => {
    const s = newSession("t1", "web");
    const r1 = await handleTurn(s, { text: "Mera Patna civil court mein zameen ka case hai, umm, Ram Prasad versus Shyam Lal" });
    expect(r1.kind).toBe("confirm");
    expect(r1.lang).toBe("hi");
    expect(r1.text).toContain("राम प्रसाद");
    const r2 = await handleTurn(s, { text: "haan" });
    expect(r2.kind).toBe("answer");
    expect(r2.answer?.cnr).toBe("BRPT010012342023");
    expect(r2.answer?.sampleData).toBe(true);
    expect(r2.text).toContain("अगली तारीख़");
    expect(db.listCases()).toHaveLength(1);
  });

  it("works in Tamil, Bengali and Marathi script", async () => {
    for (const [text, cnr, lang] of [
      ["என் வழக்கு சென்னை நீதிமன்றத்தில், முருகன் எதிர் செல்வி", "TNCH040023452023", "ta"],
      ["আমার মামলা কলকাতা কোর্টে, রফিক শেখ", "WBKO050056782024", "bn"],
      ["माझी केस पुणे कोर्टात आहे, सुनीता पवार विरुद्ध गणेश शिंदे", "MHPU030078902024", "mr"],
    ] as const) {
      const s = newSession(`t-${lang}`, "web");
      const r = await handleTurn(s, { text });
      expect(r.kind, text).toBe("confirm");
      expect(r.lang).toBe(lang);
      expect(s.pendingCnr).toBe(cnr);
    }
  });

  it("asks again on noise, then offers the photo", async () => {
    const s = newSession("t2", "web");
    expect((await handleTurn(s, { text: "" })).kind).toBe("retry");
    const r = await handleTurn(s, { text: "." });
    expect(r.text).toContain("फ़ोटो");
  });

  it("routes advice requests to free legal aid", async () => {
    const s = newSession("t3", "web");
    const r1 = await handleTurn(s, { text: "case jeetunga kya? kya karun?" });
    expect(r1.kind).toBe("advice");
    const r2 = await handleTurn(s, { text: "haan ji" });
    expect(r2.kind).toBe("legal_help");
    expect(r2.text).toContain("15100");
  });

  it("uses a correction in a 'no' reply", async () => {
    const s = newSession("t4", "web");
    await handleTurn(s, { text: "Ram Prasad versus Shyam Lal Patna" });
    const r = await handleTurn(s, { text: "nahi nahi, Sita Devi Purnia wala" });
    expect(r.kind).toBe("confirm");
    expect(s.pendingCnr).toBe("BRPU020045672022");
  });

  it("asks for a phone number on the web, then schedules the reminder", async () => {
    const s = newSession("t5", "web");
    await handleTurn(s, { text: "Ram Prasad versus Shyam Lal" });
    await handleTurn(s, { action: "yes" });
    const r1 = await handleTurn(s, { action: "remind" });
    expect(r1.kind).toBe("ask_phone");
    const r2 = await handleTurn(s, { text: "98765 43210" });
    expect(r2.kind).toBe("reminder_set");
    expect(db.listReminders()).toHaveLength(1);
    expect(db.listReminders()[0].status).toBe("scheduled");
  });

  it("reminds automatically on WhatsApp", async () => {
    const s = newSession("wa:+919876543210", "whatsapp", "+919876543210");
    await handleTurn(s, { text: "Sita Devi banam Mohan Yadav" });
    const r = await handleTurn(s, { text: "हाँ" });
    expect(r.kind).toBe("answer");
    expect(r.reminder?.status).toBe("scheduled");
  });

  it("reports a missing case", async () => {
    const s = newSession("t6", "web");
    const r = await handleTurn(s, { text: "Amit Kumar versus Rohit Singh, Jaipur" });
    expect(r.kind).toBe("not_found");
  });
});

describe("reminder timing", () => {
  it("is two days before at 8 am IST, or now if that has passed", () => {
    const now = new Date("2026-11-28T03:00:00Z");
    expect(reminderTime("2026-12-10", now)?.toISOString()).toBe("2026-12-08T02:30:00.000Z");
    expect(reminderTime("2026-11-29", now)?.toISOString()).toBe(now.toISOString());
    expect(reminderTime("2026-11-20", now)).toBeNull();
  });
});
