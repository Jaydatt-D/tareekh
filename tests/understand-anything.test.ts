// Loose speech, understood: the free model on Cloudflare turns "Tamil mein
// samjhao na", "chhodo ye sab" or "ab yaad mat dilana" into what Tareekh can
// do, while rules still decide exact things. Stopping reminders works by
// rules alone too, for when the model is down or out of its daily allowance.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stopRemindersCommand } from "@/core/nlu/commands";
import { phrases } from "@/core/i18n/phrases";
import { LANG_CODES } from "@/core/domain/types";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { outbox, subscriptions } from "@/platform/repositories/outbox";
import { sessions } from "@/platform/repositories/sessions";
import { resetRegistryStats } from "@/platform/registry";
import { runTurn } from "@/services/turn-service";

const KEYS = ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_AI_MODELS", "CLOUDFLARE_AI_USE", "ANTHROPIC_API_KEY"];
const PHONE = "+919876543210";
const CNR = "BRPT010012342023";

/** What the model hears. Everything not given is null. */
function heard(intent: string, extra: Record<string, unknown> = {}) {
  return { intent, language: "hi", cnr: null, petitioner: null, respondent: null, court: null, district: null, case_type: null, phone: null, switch_to: null, confidence: 0.9, ...extra };
}

/** Calls that asked the model what a message means (call 1), not how to word a reply (call 2). */
const heardCalls = (fn: { mock: { calls: unknown[][] } }) => fn.mock.calls.filter((c) => String((c[1] as { body?: string } | undefined)?.body ?? "").includes("NEW MESSAGE:")).length;

function model(answer: object | null) {
  const fn = vi.fn(async () =>
    answer ? new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }), { status: 200 }) : new Response("{}", { status: 429 }),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

beforeEach(async () => {
  for (const k of KEYS) delete process.env[k];
  process.env.CLOUDFLARE_ACCOUNT_ID = "acc123";
  process.env.CLOUDFLARE_API_TOKEN = "cf-token";
  reloadConfig();
  resetRegistryStats();
  await useMemoryDbForTests();
});
afterEach(() => {
  for (const k of KEYS) delete process.env[k];
  reloadConfig();
  vi.unstubAllGlobals();
});

describe("stop reminders, by rules", () => {
  it("hears a stop said next to a reminder word", () => {
    for (const said of ["reminder band karo", "याद मत दिलाना", "stop reminders", "reminder cancel kar do", "रिमाइंडर बंद करो", "remind mat karna", "ਯਾਦ ਬੰਦ ਕਰੋ"]) {
      expect(stopRemindersCommand(said), said).toBe(true);
    }
  });

  it("does not stop on a softener, a far-off 'mat', or asking for a reminder", () => {
    for (const said of ["reminder bhej do na", "yaad rakhna, date mat bhoolna", "remind me", "reminder nahi mila", "band court ka case hai Patna mein", "mujhe yaad dilana"]) {
      expect(stopRemindersCommand(said), said).toBe(false);
    }
  });
});

describe("loose speech, understood by the model", () => {
  it("switches language when asked loosely, and keeps it", async () => {
    const fn = model(heard("change_language", { switch_to: "ta" }));
    const r = await runTurn({ sessionId: "s-lang", channel: "web", text: "mere papa ko sirf Tamil hi samajh aati hai unke liye bolo", source: "typed" });
    expect(heardCalls(fn)).toBe(1);
    expect(r.lang).toBe("ta");
    const s = await sessions.get("s-lang");
    expect(s).toMatchObject({ lang: "ta", langPinned: true, stage: "idle" });
  });

  it("asks which language when none was named, and a bare name next switches", async () => {
    const fn = model(heard("change_language"));
    const r = await runTurn({ sessionId: "s-lang2", channel: "web", text: "ye bhasha samajh nahi aa rahi, koi aur wali", source: "typed", lang: "hi" });
    expect(r.kind).toBe("ask_language");
    expect(r.text).toBe(phrases("hi").askLanguage);
    expect(r.lang).toBe("hi");

    fn.mockClear();
    const next = await runTurn({ sessionId: "s-lang2", channel: "web", text: "Tamil", source: "typed" });
    expect(heardCalls(fn)).toBe(0); // a bare language name is a rule: the model only words the reply
    expect(next.lang).toBe("ta");
    expect((await sessions.get("s-lang2"))?.langPinned).toBe(true);
  });

  it("starts over when told loosely, dropping the case being confirmed", async () => {
    model(null);
    await runTurn({ sessionId: "s-new", channel: "web", text: "Ram Prasad vs Shyam Lal Patna", source: "typed", lang: "en" });
    expect((await sessions.get("s-new"))?.stage).toBe("confirm");
    model(heard("start_over"));
    await runTurn({ sessionId: "s-new", channel: "web", text: "chhodo ye sab, koi aur case dekhte hain abhi", source: "typed" });
    const s = await sessions.get("s-new");
    expect(s?.stage).toBe("idle");
    expect(s?.pendingCnr).toBeUndefined();
  });

  it("stops reminders when the model hears it, even in words the rules miss", async () => {
    await subscriptions.upsert({ cnr: CNR, contact: PHONE, channel: "whatsapp", lang: "hi" });
    await outbox.enqueue({ kind: "reminder", cnr: CNR, contact: PHONE, channel: "whatsapp", lang: "hi", text: "x", scheduledFor: new Date(Date.now() + 86_400_000).toISOString(), dedupeKey: "r1" });
    model(heard("stop_reminders"));
    const asked = await runTurn({ sessionId: `wa-${PHONE.slice(1)}`, channel: "whatsapp", phone: PHONE, text: "ab ye reminder wagairah nahi chahiye mujhe", lang: "hi" });
    expect(asked.text).toBe(phrases("hi").stopConfirm);
    model(heard("yes"));
    const r = await runTurn({ sessionId: `wa-${PHONE.slice(1)}`, channel: "whatsapp", phone: PHONE, text: "haan ji", lang: "hi" });
    expect(r.kind).toBe("reminders_stopped");
    expect(r.text).toBe(phrases("hi").remindStopped);
    expect(await subscriptions.all()).toHaveLength(0);
    expect((await outbox.list({ status: "pending" })).length).toBe(0);
  });
});

describe("stop reminders without the model", () => {
  it("works by rules when the model is down, and says so when there is nothing to stop", async () => {
    await subscriptions.upsert({ cnr: CNR, contact: PHONE, channel: "whatsapp", lang: "en" });
    const fn = model(null);
    const r = await runTurn({ sessionId: `wa-${PHONE.slice(1)}`, channel: "whatsapp", phone: PHONE, text: "reminder band karo", lang: "en" });
    expect(fn).toHaveBeenCalled(); // the model is asked first; when it fails, the rules still act
    expect(r.text).toBe(phrases("en").remindStopped);
    expect(await subscriptions.all()).toHaveLength(0);

    const again = await runTurn({ sessionId: `wa-${PHONE.slice(1)}`, channel: "whatsapp", phone: PHONE, text: "reminder band karo", lang: "en" });
    expect(again.text).toBe(phrases("en").noReminders);
  });

  it("has the reply in every language", () => {
    for (const lang of LANG_CODES) {
      expect(phrases(lang).remindStopped, lang).toBeTruthy();
      expect(phrases(lang).noReminders, lang).toBeTruthy();
    }
  });
});

describe("guards on what the model says", () => {
  it("asks instead of trusting a language the person never named", async () => {
    model(heard("change_language", { switch_to: "en" }));
    const r = await runTurn({ sessionId: "s-guess", channel: "web", text: "bhasha badal do yaar abhi", source: "typed", lang: "hi" });
    expect(r.kind).toBe("ask_language");
    expect(r.lang).toBe("hi");
  });

  it("asks when the only language named is the one in use ('mujhe Hindi nahi aati')", async () => {
    model(heard("change_language", { switch_to: "hi" }));
    const r = await runTurn({ sessionId: "s-not", channel: "web", text: "mujhe Hindi nahi aati hai bilkul", source: "typed", lang: "hi" });
    expect(r.kind).toBe("ask_language");
  });

  it("keeps the answer when the model leaves out the language field", async () => {
    const { switch_to: _, ...without } = heard("start_over");
    void _;
    model(without);
    await runTurn({ sessionId: "s-miss", channel: "web", text: "Ram Prasad vs Shyam Lal Patna", source: "typed", lang: "en" });
    model(without);
    await runTurn({ sessionId: "s-miss", channel: "web", text: "chhodo ye sab, koi aur case dekhte hain abhi", source: "typed" });
    expect((await sessions.get("s-miss"))?.stage).toBe("idle");
  });
});

describe("stopping reminders heard only by the model asks first", () => {
  const sub = () => subscriptions.upsert({ cnr: CNR, contact: PHONE, channel: "whatsapp", lang: "en" });
  const wa = `wa-${PHONE.slice(1)}`;

  it("asks, and stops on yes", async () => {
    await sub();
    model(heard("stop_reminders"));
    const r = await runTurn({ sessionId: wa, channel: "whatsapp", phone: PHONE, text: "ab ye sab bhejna rehne do bhai", lang: "en" });
    expect(r.kind).toBe("confirm_stop");
    expect(await subscriptions.all()).toHaveLength(1);
    model(heard("yes"));
    const yes = await runTurn({ sessionId: wa, channel: "whatsapp", phone: PHONE, text: "haan", lang: "en" });
    expect(yes.text).toBe(phrases("en").remindStopped);
    expect(await subscriptions.all()).toHaveLength(0);
  });

  it("keeps them on no", async () => {
    await sub();
    model(heard("stop_reminders"));
    await runTurn({ sessionId: wa, channel: "whatsapp", phone: PHONE, text: "ab ye sab bhejna rehne do bhai", lang: "en" });
    model(heard("no"));
    const no = await runTurn({ sessionId: wa, channel: "whatsapp", phone: PHONE, text: "nahi", lang: "en" });
    expect(no.text).toBe(phrases("en").stopKept);
    expect(await subscriptions.all()).toHaveLength(1);
  });

  it("never stops someone else's reminders from the web", async () => {
    await sub();
    model(null);
    const r = await runTurn({ sessionId: "web-stranger", channel: "web", phone: PHONE, text: "reminder band karo", source: "typed", lang: "en" });
    expect(r.text).toBe(phrases("en").noReminders);
    expect(await subscriptions.all()).toHaveLength(1);
  });
});

describe("yes and no without the model", () => {
  it("a plain 'haan' confirms stopping reminders when the model is down", async () => {
    await subscriptions.upsert({ cnr: CNR, contact: PHONE, channel: "whatsapp", lang: "hi" });
    const wa = `wa-${PHONE.slice(1)}`;
    model(heard("stop_reminders"));
    await runTurn({ sessionId: wa, channel: "whatsapp", phone: PHONE, text: "ab ye sab bhejna rehne do bhai", lang: "hi" });
    const fn = model(null);
    const yes = await runTurn({ sessionId: wa, channel: "whatsapp", phone: PHONE, text: "haan", lang: "hi" });
    expect(heardCalls(fn)).toBe(0);
    expect(yes.text).toBe(phrases("hi").remindStopped);
  });
});
