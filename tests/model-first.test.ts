// The model decides what a message means; rules keep only exact inputs
// (a CNR, a phone number, a numbered choice) and answer alone when the model
// cannot.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { resetRegistryStats } from "@/platform/registry";
import { sessions } from "@/platform/repositories/sessions";
import { runTurn } from "@/services/turn-service";

const CNR = "BRPT010012342023";
const said = (o: object) => ({ intent: "other", language: "en", cnr: null, petitioner: null, respondent: null, court: null, district: null, case_type: null, phone: null, switch_to: null, confidence: 0.9, reply: null, guidance: false, ...o });

/** Every model call answers with this; returns the bodies the model was sent. */
function model(answer: object | null) {
  const bodies: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: { body: string }) => {
    bodies.push(init.body);
    return answer ? new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }), { status: 200 }) : new Response("{}", { status: 500 });
  }));
  return bodies;
}

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^CLOUDFLARE_|^ANTHROPIC_/.test(k)) delete process.env[k];
  process.env.CLOUDFLARE_ACCOUNT_ID = "acc123";
  process.env.CLOUDFLARE_API_TOKEN = "cf-token";
  reloadConfig();
  resetRegistryStats();
  await useMemoryDbForTests();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openCase(id: string) {
  const s = await sessions.getOrCreate(id, "telegram", "en");
  s.lastCnr = CNR;
  s.langPinned = true;
  await sessions.save(s);
}

describe("the model decides", () => {
  it("'I have won the case' is an update, not a request for advice, and the model is asked", async () => {
    await openCase("tg-1001");
    const bodies = model(said({ intent: "update_case", reply: "Congratulations! The court record will show it once the court uploads the judgment. Shall I stop the reminders for this case?" }));
    const r = await runTurn({ sessionId: "tg-1001", channel: "telegram", text: "i want to update this case , judge has favoured in my end and i have won the case", source: "telegram" });
    expect(bodies.length).toBeGreaterThan(0);
    // The sample case's date moves with the calendar, so look for a date, not a fixed one.
    expect(bodies[0]).toMatch(/next_date: \d{1,2} [A-Z][a-z]+/);
    expect(r.meta.understoodBy).not.toBe("rules");
    expect(r.kind).not.toBe("advice");
  });

  it("an advice question gets guidance, not the 'shall I connect you' offer", async () => {
    model(said({ intent: "advice", reply: "Nobody can say who will win; it depends on the evidence and arguments.", guidance: true }));
    const r = await runTurn({ sessionId: "model-first-02", channel: "web", text: "kya main case jeet jaunga?", lang: "en" });
    expect(r.kind).toBe("advice");
    expect((await sessions.get("model-first-02"))?.stage).toBe("idle");
  });

  it("a typed CNR keeps its own digits even if the model misreads them", async () => {
    model(said({ intent: "provide_cnr", cnr: "BRPT019999992023" }));
    const r = await runTurn({ sessionId: "model-first-03", channel: "web", text: `my case is ${CNR}`, lang: "en" });
    expect(r.confirm?.cnr ?? r.card?.cnr).toBe(CNR);
  });

  it("a phone number is a phone number, whatever the model says", async () => {
    await openCase("tg-1004");
    const s = (await sessions.get("tg-1004"))!;
    s.stage = "await_phone";
    await sessions.save(s);
    model(said({ intent: "other" }));
    const r = await runTurn({ sessionId: "tg-1004", channel: "telegram", text: "9876543210", source: "telegram" });
    // Read as a number (not "other"); on Telegram reminders come to the chat, never to a number.
    expect(r.kind).toBe("connect_telegram");
  });

  it("with the model down, today's rules answer", async () => {
    await openCase("tg-1005");
    model(null);
    const r = await runTurn({ sessionId: "tg-1005", channel: "telegram", text: "agli tareekh kab hai", source: "telegram" });
    expect(r.meta.understoodBy).toBe("rules");
    expect(r.text).toMatch(/\d{1,2} [A-Z][a-z]+/);
  });

  it("a question is never saved as an update", async () => {
    await openCase("tg-1006");
    model(said({ intent: "update_case" }));
    const r = await runTurn({ sessionId: "tg-1006", channel: "telegram", text: "agli tareekh kab hai?", source: "telegram" });
    expect(r.kind).not.toBe("diary_confirm");
  });
});

describe("when the model is out (quota, outage), the rules answer", () => {
  it("'I have won the case' is not an advice question", async () => {
    const { understandByRules } = await import("@/core/nlu/rules");
    expect(understandByRules("i want to update this case , judge has favoured in my end and i have won the case", "idle", "en").intent).not.toBe("advice");
    expect(understandByRules("kya main case jeet jaunga?", "idle", "hi").intent).toBe("advice");
    expect(understandByRules("will I win my case?", "idle", "en").intent).toBe("advice");
    expect(understandByRules("should I change my lawyer", "idle", "en").intent).toBe("advice");
  });

  it("silent turns (the offline pack) never call the model", async () => {
    const bodies = model(said({ intent: "ask_next_date", reply: "x" }));
    await runTurn({ sessionId: "offline-model-first", channel: "web", text: "Ram Prasad vs Shyam Lal Patna", lang: "en", silent: true });
    await runTurn({ sessionId: "offline-model-first", channel: "web", action: "yes", silent: true });
    await runTurn({ sessionId: "offline-model-first", channel: "web", text: "what happens next in my case?", silent: true });
    expect(bodies).toHaveLength(0);
  });
});
