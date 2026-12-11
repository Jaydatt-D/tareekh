// The private API usage page: how much of each key is used and left. Calls
// are counted per day from the provider registry; each service's own usage
// API is asked live, at most once a minute, and never shows a key.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { recordFailure, recordSuccess } from "@/platform/registry";
import { usage } from "@/platform/repositories/usage";
import { databaseCheck, elevenlabsCheck, firecrawlCheck, openrouterCheck, telegramCheck, twilioCheck } from "@/adapters/usage-checks";
import { usageReport } from "@/services/usage-service";
import { audioStore } from "@/platform/repositories/audio";
import { speech } from "@/adapters";

const saved = { ...process.env };
const KEYS = {
  OPENROUTER_API_KEY: "sk-or-test-key-1234567890",
  ELEVENLABS_API_KEY: "el-test-key-1234567890",
  TWILIO_ACCOUNT_SID: "AC00000000000000000000000000000000",
  TWILIO_AUTH_TOKEN: "twilio-test-token-1234567890",
  FIRECRAWL_API_KEY: "fc-test-key-1234567890",
  TELEGRAM_BOT_TOKEN: "123456:telegram-test-token-abcdef",
  SARVAM_API_KEY: "sarvam-test-key-1234567890",
};

function setKeys(keys: Partial<typeof KEYS> = KEYS) {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_/.test(k)) delete process.env[k];
  Object.assign(process.env, keys);
  reloadConfig();
}

/** A fake fetch answering by URL. */
function answer(routes: Record<string, () => Response | Promise<Response>>) {
  const fetcher = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const hit = Object.keys(routes).find((part) => url.includes(part));
    if (!hit) throw new Error(`unexpected ${url}`);
    return routes[hit]();
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(async () => {
  setKeys({});
  await useMemoryDbForTests();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  process.env = { ...saved };
  reloadConfig();
});

describe("counting calls", () => {
  it("counts each provider call by day", async () => {
    const day1 = new Date("2026-12-09T10:00:00Z");
    const day2 = new Date("2026-12-10T10:00:00Z");
    await usage.count({ provider: "sarvam", capability: "tts", ok: true }, day1);
    await usage.count({ provider: "sarvam", capability: "tts", ok: true }, day2);
    await usage.count({ provider: "sarvam", capability: "tts", ok: false, error: "HTTP 402 insufficient credits" }, day2);
    const rows = await usage.summary(7, day2);
    expect(rows).toEqual([expect.objectContaining({ provider: "sarvam", capability: "tts", calls: 3, failures: 1, lastError: "HTTP 402 insufficient credits" })]);
    const today = await usage.summary(1, day2);
    expect(today[0]).toMatchObject({ calls: 2, failures: 1 });
  });

  it("the registry's calls are counted, but free local fallbacks are not", async () => {
    recordSuccess("stt", "sarvam", 120);
    recordFailure("llm", "openrouter", new Error("HTTP 429"));
    recordSuccess("llm", "rules", 1);
    await vi.waitFor(async () => expect((await usage.summary(1)).length).toBe(2));
    const rows = await usage.summary(1);
    expect(rows.map((r) => `${r.provider}/${r.capability}`).sort()).toEqual(["openrouter/llm", "sarvam/stt"]);
  });

  it("characters spoken are added for TTS", async () => {
    vi.spyOn(speech, "serverTtsAvailable").mockReturnValue(true);
    process.env.TTS_ORDER = "sarvam,browser"; // whatever the run's own setting
    setKeys({ SARVAM_API_KEY: KEYS.SARVAM_API_KEY });
    answer({ "api.sarvam.ai": () => json({ audios: [Buffer.from("ID3-mp3").toString("base64")] }) });
    const words = "आपकी अगली तारीख 14 दिसंबर है।";
    await speech.synthesize(words, "hi");
    await vi.waitFor(async () => expect((await usage.summary(1)).find((r) => r.capability === "tts")?.units).toBe(words.length));
    // The same words again come from storage: no new characters.
    expect(await audioStore.has((await speech.cached(words, "hi"))!.id)).toBe(true);
    await speech.synthesize(words, "hi");
    expect((await usage.summary(1)).find((r) => r.capability === "tts")?.units).toBe(words.length);
  });
});

describe("live checks", () => {
  it("OpenRouter: used, left and the free tier", async () => {
    setKeys({ OPENROUTER_API_KEY: KEYS.OPENROUTER_API_KEY });
    answer({ "openrouter.ai/api/v1/key": () => json({ data: { usage: 0.42, limit: 5, limit_remaining: 4.58, is_free_tier: true } }) });
    const c = await openrouterCheck();
    expect(c.status).toBe("ok");
    expect(c.lines.join(" ")).toMatch(/4\.58/);
    expect(c.lines.join(" ")).toMatch(/free/i);
  });

  it("OpenRouter: under 10% left is running low", async () => {
    setKeys({ OPENROUTER_API_KEY: KEYS.OPENROUTER_API_KEY });
    answer({ "openrouter.ai": () => json({ data: { usage: 4.7, limit: 5, limit_remaining: 0.3, is_free_tier: false } }) });
    expect((await openrouterCheck()).status).toBe("low");
  });

  it("ElevenLabs: characters left, and a key without the permission says how to fix it", async () => {
    setKeys({ ELEVENLABS_API_KEY: KEYS.ELEVENLABS_API_KEY });
    answer({ "api.elevenlabs.io/v1/user/subscription": () => json({ tier: "free", character_count: 9500, character_limit: 10000, next_character_count_reset_unix: 1767225600 }) });
    const low = await elevenlabsCheck();
    expect(low.status).toBe("low");
    expect(low.lines.join(" ")).toMatch(/500/);

    answer({ "api.elevenlabs.io": () => json({ detail: { status: "missing_permissions", message: "The API key you used is missing the permission user_read" } }, 401) });
    const denied = await elevenlabsCheck();
    expect(denied.status).toBe("error");
    expect(denied.headline).toBe("Turn on the key's User → Read permission to see usage");
  });

  it("Twilio: the balance, low under 1", async () => {
    setKeys({ TWILIO_ACCOUNT_SID: KEYS.TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN: KEYS.TWILIO_AUTH_TOKEN });
    const fetcher = answer({ "/Balance.json": () => json({ balance: "0.52", currency: "USD" }) });
    const c = await twilioCheck();
    expect(c.status).toBe("low");
    expect(c.headline).toMatch(/0\.52 USD/);
    const auth = (fetcher.mock.calls[0][1] as RequestInit).headers as Record<string, string>;
    expect(auth.Authorization).toMatch(/^Basic /);
  });

  it("Firecrawl: credits left", async () => {
    setKeys({ FIRECRAWL_API_KEY: KEYS.FIRECRAWL_API_KEY });
    answer({ "api.firecrawl.dev/v1/team/credit-usage": () => json({ success: true, data: { remaining_credits: 412 } }) });
    const c = await firecrawlCheck();
    expect(c.status).toBe("ok");
    expect(c.headline).toMatch(/412/);
  });

  it("Telegram: the webhook's state", async () => {
    setKeys({ TELEGRAM_BOT_TOKEN: KEYS.TELEGRAM_BOT_TOKEN });
    answer({ "/getWebhookInfo": () => json({ ok: true, result: { url: "https://x.vercel.app/api/telegram", pending_update_count: 0, last_error_message: "Connection reset" } }) });
    const c = await telegramCheck();
    expect(c.status).toBe("ok");
    expect(c.lines.join(" ")).toMatch(/Connection reset/);
  });

  it("a key not set says so without calling anyone", async () => {
    const fetcher = answer({});
    expect((await openrouterCheck()).status).toBe("not_set");
    expect((await twilioCheck()).status).toBe("not_set");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("the database's size", async () => {
    const c = await databaseCheck();
    expect(["ok", "low"]).toContain(c.status);
    expect(c.headline).toMatch(/MB|KB|in memory/);
  });
});

describe("the report", () => {
  it("every check failing or hanging still gives a report within 6 s", async () => {
    setKeys(KEYS);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: unknown, init?: RequestInit) => new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))),
    );
    const pending = usageReport({ fresh: true });
    await vi.advanceTimersByTimeAsync(6_000);
    const report = await pending;
    const live = report.services.filter((s) => ["openrouter", "elevenlabs", "twilio", "firecrawl", "telegram"].includes(s.id));
    expect(live).toHaveLength(5);
    for (const s of live) expect(s.live.status, s.id).toBe("error");
  });

  it("no key value appears anywhere in the report", async () => {
    setKeys(KEYS);
    answer({
      "openrouter.ai": () => json({ error: { message: `bad key ${KEYS.OPENROUTER_API_KEY}` } }, 401),
      "api.elevenlabs.io": () => json({ detail: { message: `key ${KEYS.ELEVENLABS_API_KEY} invalid` } }, 401),
      "api.twilio.com": () => json({ message: `Authenticate ${KEYS.TWILIO_AUTH_TOKEN}` }, 401),
      "api.firecrawl.dev": () => json({ error: `Unauthorized ${KEYS.FIRECRAWL_API_KEY}` }, 401),
      "api.telegram.org": () => json({ ok: false, description: "Unauthorized" }, 401),
    });
    await usage.count({ provider: "sarvam", capability: "tts", ok: false, error: `HTTP 401 for key ${KEYS.SARVAM_API_KEY}` });
    const text = JSON.stringify(await usageReport({ fresh: true }));
    for (const value of Object.values(KEYS)) expect(text).not.toContain(value);
    expect(text).not.toContain("telegram-test-token");
  });

  it("quota errors are flagged", async () => {
    setKeys({ SARVAM_API_KEY: KEYS.SARVAM_API_KEY });
    await usage.count({ provider: "sarvam", capability: "tts", ok: false, error: "HTTP 402: insufficient credits" });
    const report = await usageReport({ fresh: true });
    const sarvam = report.services.find((s) => s.id === "sarvam")!;
    expect(sarvam.quota).toBe(true);
    expect(sarvam.live.status).toBe("no_api");
    expect(sarvam.live.dashboardUrl).toMatch(/^https:\/\//);
    expect(report.services.map((s) => s.id).slice(0, 6)).toEqual(["sarvam", "elevenlabs", "openrouter", "twilio", "telegram", "database"]);
  });

  it("an optional backup with no key says it isn't used, not that something is missing", async () => {
    setKeys({});
    const report = await usageReport({ fresh: true });
    const status = Object.fromEntries(report.services.map((s) => [s.id, s.live.status]));
    expect(status).toMatchObject({ firecrawl: "not_used", anthropic: "not_used", wispr: "not_used", bhashini: "not_used" });
    expect(status).toMatchObject({ sarvam: "not_set", openrouter: "not_set", elevenlabs: "not_set", twilio: "not_set", telegram: "not_set" });
    const wispr = report.services.find((s) => s.id === "wispr")!;
    expect(wispr.live.headline).toBe("Not used: an optional backup");
    expect(wispr.live.lines).toEqual(["Add WISPR_API_KEY to turn it on"]);
    // Out of the way, after the services the app needs.
    expect(report.services.slice(-4).map((s) => s.live.status)).toEqual(["not_used", "not_used", "not_used", "not_used"]);
  });

  it("live answers are kept for a minute unless asked fresh", async () => {
    setKeys({ OPENROUTER_API_KEY: KEYS.OPENROUTER_API_KEY });
    const fetcher = answer({ "openrouter.ai": () => json({ data: { usage: 1, limit: null, limit_remaining: null, is_free_tier: true } }) });
    await usageReport({ fresh: true });
    await usageReport();
    expect(fetcher).toHaveBeenCalledTimes(1);
    await usageReport({ fresh: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
