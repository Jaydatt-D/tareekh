// Free models on Cloudflare Workers AI, the only free language models: the
// request sent, what happens when a model is busy, slow or sloppy, and which
// jobs may spend the daily allowance.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/adapters";
import { jsonIn } from "@/adapters/llm/cloudflare";
import { SECOND_READ_GRACE_MS } from "@/adapters/llm/chat-completions";
import { phrases } from "@/core/i18n/phrases";
import { config, keyStatus, reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { resetRegistryStats } from "@/platform/registry";
import { runTurn } from "@/services/turn-service";

const KEYS = ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_AI_MODELS", "CLOUDFLARE_AI_USE", "ANTHROPIC_API_KEY"];
const CF_URL = "https://api.cloudflare.com/client/v4/accounts/acc123/ai/v1/chat/completions";
const photo = { data: Buffer.from("fake-jpeg"), mediaType: "image/jpeg" };
const notice = { legible: true, kind: "notice", order_text: null, language: "en", cnr: "brpt01-001234-2023", petitioner: "Ram Prasad ... Plaintiff", respondent: "Shyam Lal", court: null, district: "Patna", next_date: null };
const reply = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
const busy = (status = 429) => new Response(JSON.stringify({ errors: [{ message: "busy" }] }), { status });

type Sent = { url: string; headers: Record<string, string>; body: Record<string, unknown> & { model: string; messages: { content: unknown }[] } };

function mockFetch(...responses: Response[]) {
  const sent: Sent[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    sent.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    return responses.shift() ?? busy();
  });
  vi.stubGlobal("fetch", fn);
  return { fn, sent };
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

describe("Cloudflare Workers AI", () => {
  it("sends the photo to Gemma 4 on the account's endpoint, with thinking off, and reads the answer", async () => {
    const { sent } = mockFetch(reply(JSON.stringify(notice)));
    const out = await llm.readNotice(photo);
    expect(out).toMatchObject({ legible: true, cnr: "BRPT010012342023", petitioner: "Ram Prasad", provider: "cloudflare" });
    expect(sent[0].url).toBe(CF_URL);
    expect(sent[0].headers).toMatchObject({ Authorization: "Bearer cf-token" });
    expect(sent[0].body.model).toBe("@cf/google/gemma-4-26b-a4b-it");
    // Thinking is slow and spends the daily allowance.
    expect(sent[0].body).toMatchObject({ chat_template_kwargs: { enable_thinking: false }, temperature: 0 });
    // The photo before the instruction: otherwise Gemma 4 dropped words from the order.
    expect((sent[0].body.messages[1].content as unknown[])[0]).toEqual({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${photo.data.toString("base64")}` } });
  });

  it("asks Gemma 4 again if the first request is slow", () => {
    expect(config.cloudflare.models).toEqual(["@cf/google/gemma-4-26b-a4b-it", "@cf/google/gemma-4-26b-a4b-it"]);
  });

  it("no default model is a thinking model", () => {
    for (const model of config.cloudflare.models) expect(model).not.toMatch(/reason|think|-r1\b|qwq/i);
  });

  it("tries the next model when one is busy or answers in the wrong shape", async () => {
    process.env.CLOUDFLARE_AI_MODELS = "@cf/a/one,@cf/b/two";
    reloadConfig();
    const first = mockFetch(busy(500), reply("```json\n" + JSON.stringify(notice) + "\n```"));
    expect((await llm.readNotice(photo))?.petitioner).toBe("Ram Prasad");
    expect(first.sent.map((s) => s.body.model)).toEqual(["@cf/a/one", "@cf/b/two"]);

    // Left-out keys count as null; a wrong value does not pass.
    const sparse = Object.fromEntries(Object.entries(notice).filter(([, v]) => v !== null));
    mockFetch(reply('{"legible":"maybe"}'), reply(JSON.stringify(sparse)));
    expect((await llm.readNotice(photo))?.district).toBe("Patna");
  });

  it("reads a photo twice at once, and goes on with one read if the other is late", async () => {
    process.env.CLOUDFLARE_AI_MODELS = "@cf/a/one,@cf/b/two";
    reloadConfig();
    vi.useFakeTimers();
    try {
      const models: string[] = [];
      vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
        models.push(JSON.parse(String(init.body)).model);
        return models.length === 1 ? new Promise(() => {}) : Promise.resolve(reply(JSON.stringify(notice)));
      });
      const out = llm.readNotice(photo);
      await vi.advanceTimersByTimeAsync(10);
      expect(models).toEqual(["@cf/a/one", "@cf/b/two"]);
      await vi.advanceTimersByTimeAsync(SECOND_READ_GRACE_MS + 10);
      const r = await out;
      expect(r?.petitioner).toBe("Ram Prasad");
      expect(r?.check).toBe("single");
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads an order twice and explains it with the Order Reader when the reads agree", async () => {
    const order = { ...notice, kind: "order", order_text: "Time allowed for W.S. subject to cost of Rs. 500/- to be paid to the plaintiff." };
    const { fn } = mockFetch(reply(JSON.stringify(order)), reply(JSON.stringify(order)));
    const t = await runTurn({ sessionId: `cf-${Math.random()}`, channel: "web", image: photo, lang: "hi" });
    expect(t.kind).toBe("order_explained");
    expect(t.meta.groundedBy).toBe("template");
    expect(t.text).toContain("₹500");
    expect(t.text).not.toContain(phrases("hi").photoCheckNumbers);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("does not guess when the two reads differ on an amount", async () => {
    const read = (amount: string) => reply(JSON.stringify({ ...notice, kind: "order", order_text: `Time allowed for W.S. subject to cost of Rs. ${amount}/- to be paid to the plaintiff.` }));
    mockFetch(read("500"), read("5,000"));
    const t = await runTurn({ sessionId: `cf-${Math.random()}`, channel: "web", image: photo, lang: "en" });
    expect(t.kind).toBe("blurry");
    expect(t.text).toBe(phrases("en").photoUnsure);
    expect(t.text).not.toContain("500");
  });

  it("does not guess when the two reads differ on what the order says", async () => {
    const read = (what: string) => reply(JSON.stringify({ ...notice, kind: "order", order_text: what }));
    mockFetch(read("Parties to maintain status quo till next date."), read("Parties to maintain quo till next date."));
    const t = await runTurn({ sessionId: `cf-${Math.random()}`, channel: "web", image: photo, lang: "en" });
    expect(t.text).toBe(phrases("en").photoUnsure);
  });

  it("asks to check the numbers when the order was read only once", async () => {
    const order = { ...notice, kind: "order", order_text: "Time allowed for W.S. subject to cost of Rs. 500/- to be paid to the plaintiff." };
    mockFetch(reply(JSON.stringify(order)), busy(500));
    const t = await runTurn({ sessionId: `cf-${Math.random()}`, channel: "web", image: photo, lang: "en" });
    expect(t.kind).toBe("order_explained");
    expect(t.text).toContain(phrases("en").photoCheckNumbers);
  });

  it("when its daily allowance is used up, the person is asked to try again, not told a key is missing", async () => {
    mockFetch(busy(429));
    const t = await runTurn({ sessionId: `cf-${Math.random()}`, channel: "web", image: photo, lang: "en" });
    expect(t.kind).toBe("photo_unavailable");
    expect(t.text).toBe(phrases("en").photoFailed);
  });

  it("by default reads photos and understands loose speech, but never explains", async () => {
    expect([llm.available("photo"), llm.available("understand"), llm.available("explain")]).toEqual([true, true, false]);
    // Exact things are read by the rules: no request to understand a CNR
    // (the model may still word the reply).
    const { fn } = mockFetch();
    await runTurn({ sessionId: `cf-${Math.random()}`, channel: "web", text: "BRPT010012342023", source: "typed" });
    expect(fn.mock.calls.filter((c) => String((c[1] as { body?: string } | undefined)?.body ?? "").includes("NEW MESSAGE:"))).toHaveLength(0);

    process.env.CLOUDFLARE_AI_USE = "photo";
    reloadConfig();
    expect(llm.available("understand")).toBe(false);
  });

  it("needs both the account ID and the token", () => {
    expect(keyStatus().cloudflare).toBe(true);
    delete process.env.CLOUDFLARE_API_TOKEN;
    reloadConfig();
    expect(keyStatus().cloudflare).toBe(false);
    expect(llm.available("photo")).toBe(false);
  });

  it("finds JSON inside extra words and rejects replies without it", () => {
    expect(jsonIn('Here it is: {"a":{"b":1}} Done.')).toEqual({ a: { b: 1 } });
    // Text, or a second object, after the answer; braces inside strings.
    expect(jsonIn('{"a":1}\n\nNote: {"x":2}')).toEqual({ a: 1 });
    expect(jsonIn('{"t":"a } b \\" {"}')).toEqual({ t: 'a } b " {' });
    expect(() => jsonIn("Sorry, I can't.")).toThrow();
  });
});
