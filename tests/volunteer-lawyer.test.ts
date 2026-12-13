// Asking for a lawyer, or to start a case of one's own: the free legal aid
// line, then a volunteer lawyer from the queue, on a yes. No API keys.

import crypto from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { LANG_CODES } from "@/core/domain/types";
import { VOLUNTEER_WORDS } from "@/core/i18n/volunteer-words";
import { understandByRules } from "@/core/nlu/rules";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { assist } from "@/platform/repositories/assist";
import { runTurn } from "@/services/turn-service";
import { POST as queuePost } from "@/app/api/v1/lawyer/queue/[id]/route";
import { LAWYER_COOKIE, lawyerAccounts } from "@/services/lawyer-service";

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_|_ACCOUNT_ID$|_AI_USE$/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
});

const ASKS = [
  "I want to file a case against my neighbour, I need a lawyer",
  "My landlord is not returning my deposit, help me find a lawyer",
  "I want to raise a dispute",
  "mujhe vakil chahiye",
  "मुझे अपने पड़ोसी के खिलाफ केस करना है",
  "मुझे एक वकील ढूंढ दो",
  "எனக்கு ஒரு வழக்கறிஞர் வேண்டும்",
  "আমার একজন উকিল দরকার",
  "मला वकील पाहिजे",
  "నాకు లాయర్ కావాలి",
  "મારે વકીલ જોઈએ",
  "ನನಗೆ ವಕೀಲ ಬೇಕು",
  "എനിക്ക് വക്കീൽ വേണം",
  "ਮੈਨੂੰ ਵਕੀਲ ਚਾਹੀਦਾ ਹੈ",
];

describe("asking for a lawyer", () => {
  it("is understood in every language, and never as a case search", () => {
    for (const t of ASKS) expect(understandByRules(t, "idle").intent, t).toBe("legal_help");
    for (const t of ["mera vakil aaj nahi aaya", "Ram Prasad versus Shyam Lal", "my lawyer is Adv. Mehta"]) expect(understandByRules(t, "idle").intent, t).not.toBe("legal_help");
  });

  it("has its words in all 10 languages", () => {
    for (const l of LANG_CODES) for (const v of Object.values(VOLUNTEER_WORDS[l])) expect(v.length, l).toBeGreaterThan(10);
  });

  it("on the web: offers a volunteer, asks for a number, and queues it", async () => {
    const s = crypto.randomUUID();
    const t1 = await runTurn({ sessionId: s, channel: "web", text: "I want to file a case against my landlord, I need a lawyer", source: "typed" });
    expect(t1.kind).toBe("lawyer_offer");
    expect(t1.text).toContain("15100");
    expect(t1.text).toContain(VOLUNTEER_WORDS.en.offer);
    expect(t1.expectsReply).toBe(true);
    const t2 = await runTurn({ sessionId: s, channel: "web", text: "yes", source: "typed" });
    expect(t2.kind).toBe("lawyer_phone");
    expect(await assist.list()).toHaveLength(0);
    const bad = await runTurn({ sessionId: s, channel: "web", text: "98765", source: "typed" });
    expect(bad.kind).toBe("lawyer_phone");
    const t3 = await runTurn({ sessionId: s, channel: "web", text: "98765 43210", source: "typed" });
    expect(t3.kind).toBe("lawyer_queued");
    const [q] = await assist.list();
    expect(q).toMatchObject({ kind: "legal_aid", status: "open", lang: "en" });
    expect(q.contact).toContain("9876543210");
    expect(String(q.details.said)).toContain("landlord");
  });

  it("on Telegram: the chat is the contact, so a yes queues it at once", async () => {
    const s = `tg-${Date.now()}`;
    const t1 = await runTurn({ sessionId: s, channel: "telegram", text: "मुझे वकील चाहिए, पड़ोसी पर केस करना है", source: "typed" });
    expect(t1.kind).toBe("lawyer_offer");
    const t2 = await runTurn({ sessionId: s, channel: "telegram", text: "हाँ", source: "typed" });
    expect(t2.kind).toBe("lawyer_queued");
    expect(t2.text).toBe(VOLUNTEER_WORDS.hi.queued);
    const [q] = await assist.list();
    expect(q).toMatchObject({ kind: "legal_aid", lang: "hi" });
    expect(q.contact).toMatch(/^tg:/);
  });

  it("a no queues nothing", async () => {
    const s = crypto.randomUUID();
    await runTurn({ sessionId: s, channel: "web", text: "find me a lawyer", source: "typed" });
    const t2 = await runTurn({ sessionId: s, channel: "web", text: "no", source: "typed" });
    expect(t2.kind).toBe("no");
    expect(await assist.list()).toHaveLength(0);
  });
});

describe("the volunteer who takes it", () => {
  it("writes to a Telegram request only after taking it; a phone request is called instead", async () => {
    const l = await lawyerAccounts.create({ name: "Adv. Volunteer", enrolment: `V/${crypto.randomInt(1e6)}/2021` });
    const { code } = await lawyerAccounts.invite(l.id);
    await lawyerAccounts.join(code, "a-long-password");
    const token = await lawyerAccounts.signIn(l.enrolment, "a-long-password");
    const post = (id: number, body: unknown) =>
      queuePost(new Request(`http://localhost/api/v1/lawyer/queue/${id}`, { method: "POST", headers: { "content-type": "application/json", cookie: `${LAWYER_COOKIE}=${token}`, "x-forwarded-for": `10.9.${crypto.randomInt(250)}.${crypto.randomInt(250)}` }, body: JSON.stringify(body) }), { params: Promise.resolve({ id: String(id) }) });
    const tg = await assist.create({ kind: "legal_aid", lang: "hi", contact: "tg:12345", details: { said: "vakil chahiye" } });
    const phone = await assist.create({ kind: "legal_aid", lang: "en", contact: "+919876543210", details: { said: "need a lawyer" } });
    expect((await post(tg.id, { action: "message", text: "Namaste" })).status).toBe(400);
    expect((await post(tg.id, { action: "take" })).status).toBe(200);
    const sent = await post(tg.id, { action: "message", text: "Namaste, main aapki madad karunga." });
    expect(sent.status).toBe(200);
    // No bot token in tests: nothing really goes out.
    expect(await sent.json()).toMatchObject({ ok: true, sent: false });
    await post(phone.id, { action: "take" });
    expect((await post(phone.id, { action: "message", text: "Hello" })).status).toBe(400);
  });
});
