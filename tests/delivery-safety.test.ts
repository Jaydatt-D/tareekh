// Delivery that keeps going when one part fails: a message that throws
// doesn't stop the rest, the dispatcher stops claiming when its time is up,
// a voice note that fails never re-sends the text, one blocked chat doesn't
// open the breaker for everyone, and Case Watch only fetches cases someone
// is waiting on, within its time budget.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audioIdFor, messaging, speech } from "@/adapters";
import { sampleCases } from "@/adapters/courts/sample-data";
import { reloadConfig } from "@/platform/config";
import { store, useMemoryDbForTests } from "@/platform/db";
import { isOpen, recordFailure, resetRegistryStats } from "@/platform/registry";
import { audioStore } from "@/platform/repositories/audio";
import { cases } from "@/platform/repositories/cases";
import { outbox, subscriptions } from "@/platform/repositories/outbox";
import { people } from "@/platform/repositories/people";
import { caseService } from "@/services/case-service";
import { cleanup } from "@/services/cleanup";
import { outboxService } from "@/services/outbox-service";
import { runCaseWatch } from "@/services/watch-service";

const saved = { ...process.env };
const sample = sampleCases().find((c) => c.cnr === "BRPT010012342023")!;
/** A case as the court records show it, under a CNR the sample set doesn't have. */
const liveCase = (cnr: string, extra: { disposed?: boolean } = {}) => ({
  ...sample,
  cnr,
  status: { ...sample.status, disposed: Boolean(extra.disposed) },
  source: { kind: "live" as const, provider: "firecrawl", observedAt: new Date().toISOString() },
});

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  reloadConfig();
  resetRegistryStats();
  await useMemoryDbForTests();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  process.env = { ...saved };
  reloadConfig();
});

/** n updates for one case, due now. */
async function dueUpdates(n: number) {
  for (let i = 0; i < n; i++) {
    await outbox.enqueue({ kind: "update", cnr: "DLCT010000012024", contact: `+9198000001${i}`, channel: "whatsapp", lang: "hi", text: `m${i}`, scheduledFor: new Date(Date.now() - 60_000).toISOString(), dedupeKey: `update:${i}` });
  }
}
/** Every row's status, sorted (which row a batch holds first doesn't matter here). */
const statuses = async () => (await outbox.list()).map((i) => i.status).sort();

describe("dispatching", () => {
  it("one message that throws doesn't stop the rest; cleanup puts it back in the queue later", async () => {
    await dueUpdates(3);
    const deliver = outboxService.deliver.bind(outboxService);
    vi.spyOn(outboxService, "deliver").mockRejectedValueOnce(new Error("database went away")).mockImplementation(deliver);
    expect(await outboxService.dispatchDue()).toBe(3);
    expect(await statuses()).toEqual(["sending", "simulated", "simulated"]);

    // Too early: it may still be sending.
    await cleanup(new Date(Date.now() + 5 * 60_000));
    expect(await statuses()).toEqual(["sending", "simulated", "simulated"]);
    expect((await cleanup(new Date(Date.now() + 11 * 60_000))).outbox_requeued).toBe(1);
    expect(await statuses()).toEqual(["pending", "simulated", "simulated"]);
  });

  it("a failure before sending (re-planning) still leaves the row to be retried, not stuck", async () => {
    const record = liveCase("DLCT010000012024");
    await subscriptions.upsert({ cnr: record.cnr, contact: "+919800000020", channel: "whatsapp", lang: "hi" });
    const item = await outbox.enqueue({ kind: "reminder", cnr: record.cnr, contact: "+919800000020", channel: "whatsapp", lang: "hi", text: "x", scheduledFor: new Date().toISOString(), dedupeKey: `reminder:${record.cnr}:+919800000020:2099-01-01` });
    vi.spyOn(caseService, "get").mockResolvedValue({ record, outdated: false, provider: "test", changes: [] });
    vi.spyOn(outboxService, "onCaseChanged").mockRejectedValue(new Error("boom"));
    const out = await outboxService.deliver((await outbox.claim(item!.id))!);
    expect(out).toMatchObject({ status: "pending", error: "boom" });
  });

  it("stops claiming when its time is up, and hands back what it didn't try", async () => {
    await dueUpdates(6);
    let now = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    vi.spyOn(outboxService, "deliver").mockImplementation(async (item) => {
      now += 600;
      await outbox.finish(item.id, { status: "simulated" });
      return undefined;
    });
    expect(await outboxService.dispatchDue({ budgetMs: 1000, batch: 3 })).toBe(2);
    expect(await statuses()).toEqual(["pending", "pending", "pending", "pending", "simulated", "simulated"]);
    // The one handed back was never tried.
    expect((await outbox.list()).find((i) => i.status === "pending" && i.attempts !== 0)).toBeUndefined();
  });
});

describe("messaging", () => {
  let calls: string[] = [];
  /** A fake Bot API: `fail` decides the answer per method. */
  function fakeTelegram(fail: (method: string) => { code: number; description: string } | null) {
    calls = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        const method = String(url).split("/").pop()!;
        calls.push(method);
        const bad = fail(method);
        const body = bad ? { ok: false, error_code: bad.code, description: bad.description } : { ok: true, result: { message_id: calls.length } };
        return new Response(JSON.stringify(body), { status: bad?.code ?? 200, headers: { "Content-Type": "application/json" } });
      }),
    );
  }
  async function telegramReminder() {
    const item = await outbox.enqueue({ kind: "update", cnr: "DLCT010000012024", contact: "tg:42", channel: "telegram", lang: "hi", text: "The date moved.", scheduledFor: new Date().toISOString(), dedupeKey: "update:tg" });
    return (await outbox.claim(item!.id))!;
  }

  beforeEach(async () => {
    process.env.TELEGRAM_BOT_TOKEN = "123456:test-token";
    reloadConfig();
    // Someone who speaks to the bot gets a voice note with the text.
    await people.setPrefersVoice("tg-42", true);
    vi.spyOn(speech, "synthesize").mockImplementation(async (words, lang) => {
      const id = audioIdFor(words, lang);
      await audioStore.put(id, Buffer.from([1, 2]), "audio/mpeg", null);
      return { id, url: `/api/audio/${id}`, provider: "sarvam", cached: false, ms: 5 };
    });
  });

  it("a voice note that fails doesn't fail the message: the text is sent once, never again", async () => {
    fakeTelegram((m) => (m === "sendVoice" ? { code: 500, description: "Internal Server Error" } : null));
    const out = await outboxService.deliver(await telegramReminder());
    expect(out?.status).toBe("sent");
    expect(calls).toEqual(["sendMessage", "sendVoice"]);
  });

  it("a chat that blocked the bot fails at once, and doesn't open the breaker for everyone", async () => {
    fakeTelegram(() => ({ code: 403, description: "Forbidden: bot was blocked by the user" }));
    for (let i = 0; i < 4; i++) {
      const item = await outbox.enqueue({ kind: "update", cnr: "DLCT010000012024", contact: "tg:42", channel: "telegram", lang: "hi", text: "x", scheduledFor: new Date().toISOString(), dedupeKey: `update:blocked:${i}` });
      expect((await outboxService.deliver((await outbox.claim(item!.id))!))?.status).toBe("failed");
    }
    expect(isOpen("messaging", "telegram")).toBe(false);
    // Another chat still gets its message.
    fakeTelegram(() => null);
    await expect(messaging.sendTelegram("tg:43", "hello")).resolves.toMatchObject({ provider: "telegram" });
  });
});

describe("court data", () => {
  it("with the live source's breaker open, a known case comes from the saved copy, not 'not found'", async () => {
    process.env.FIRECRAWL_API_KEY = "fc-test";
    reloadConfig();
    const record = liveCase("DLCT010000012024");
    await cases.upsert(record);
    for (let i = 0; i < 3; i++) recordFailure("courts", "firecrawl", new Error("timeout"));
    const fetchSpy = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await caseService.get(record.cnr, { fresh: true });
    expect(res).toMatchObject({ outdated: true, provider: "cache" });
    expect(res?.record.nextHearing?.date).toBe(record.nextHearing!.date);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("Case Watch", () => {
  async function watched(cnr: string, opts: { disposed?: boolean; subscribed?: boolean; updatedAt?: string; record?: ReturnType<typeof liveCase> } = {}) {
    const record = opts.record ?? liveCase(cnr, opts);
    await cases.upsert(record, { track: true });
    if (opts.subscribed !== false) await subscriptions.upsert({ cnr, contact: `+91980000${cnr.slice(-6)}`, channel: "whatsapp", lang: "hi" });
    if (opts.updatedAt) await (await store()).run("UPDATE cases SET updated_at = ? WHERE cnr = ?", opts.updatedAt, cnr);
  }

  it("fetches only pending court cases someone is subscribed to; never sample cases", async () => {
    await watched("DLCT010000012024");
    await watched("DLCT010000022024", { disposed: true });
    await watched("DLCT010000032024", { subscribed: false });
    await watched(sample.cnr, { record: sample as never });
    const get = vi.spyOn(caseService, "get").mockImplementation(async (cnr) => ({ record: liveCase(cnr), outdated: false, provider: "test", changes: [] }));
    const report = await runCaseWatch();
    expect(get.mock.calls.map((c) => c[0])).toEqual(["DLCT010000012024"]);
    expect(report.checked).toBe(1);
  });

  it("stops starting fetches when its time is up; the ones checked longest ago go first", async () => {
    await watched("DLCT010000012024", { updatedAt: "2026-12-10T03:00:00.000Z" });
    await watched("DLCT010000022024", { updatedAt: "2026-12-10T01:00:00.000Z" });
    await watched("DLCT010000032024", { updatedAt: "2026-12-10T02:00:00.000Z" });
    let now = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const get = vi.spyOn(caseService, "get").mockImplementation(async (cnr) => {
      now += 30_000;
      return { record: liveCase(cnr), outdated: false, provider: "test", changes: [] };
    });
    const report = await runCaseWatch();
    expect(get.mock.calls.map((c) => c[0])).toEqual(["DLCT010000022024", "DLCT010000032024"]);
    expect(report.checked).toBe(2);
  });
});
