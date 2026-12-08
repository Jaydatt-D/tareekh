// Free models through OpenRouter: the request sent, what happens when a model
// is busy or sloppy, and which jobs may spend the small daily allowance.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/adapters";
import { jsonIn } from "@/adapters/llm/openrouter";
import { phrases } from "@/core/i18n/phrases";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { resetRegistryStats } from "@/platform/registry";
import { runTurn } from "@/services/turn-service";

const photo = { data: Buffer.from("fake-jpeg"), mediaType: "image/jpeg" };
const notice = { legible: true, kind: "notice", order_text: null, language: "en", cnr: "brpt01-001234-2023", petitioner: "Ram Prasad ... Plaintiff", respondent: "Shyam Lal", court: null, district: "Patna", next_date: null };
const reply = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
const busy = () => new Response(JSON.stringify({ error: { message: "rate limited" } }), { status: 429 });

function mockFetch(...responses: Response[]) {
  const bodies: { model: string; response_format: unknown; messages: { role: string; content: unknown }[] }[] = [];
  const fn = vi.fn(async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return responses.shift() ?? busy();
  });
  vi.stubGlobal("fetch", fn);
  return { fn, bodies };
}

describe("OpenRouter", () => {
  beforeEach(async () => {
    process.env.OPENROUTER_API_KEY = "or-1";
    process.env.OPENROUTER_MODELS = "first/model:free,second/model:free";
    reloadConfig();
    resetRegistryStats();
    await useMemoryDbForTests();
  });
  afterEach(() => {
    for (const k of ["OPENROUTER_API_KEY", "OPENROUTER_MODELS", "OPENROUTER_USE"]) delete process.env[k];
    reloadConfig();
    vi.unstubAllGlobals();
  });

  it("sends the photo and reads the JSON answer", async () => {
    const { fn, bodies } = mockFetch(reply(JSON.stringify(notice)));
    const out = await llm.readNotice(photo);
    expect(out).toMatchObject({ legible: true, cnr: "BRPT010012342023", petitioner: "Ram Prasad", provider: "openrouter" });
    expect(fn.mock.calls[0][0]).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(fn.mock.calls[0][1].headers).toMatchObject({ Authorization: "Bearer or-1" });
    expect(bodies[0]).toMatchObject({ model: "first/model:free", response_format: { type: "json_object" } });
    expect(bodies[0].messages[1].content).toContainEqual({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${photo.data.toString("base64")}` } });
  });

  it("asks the next model when one is busy or answers in the wrong shape", async () => {
    const first = mockFetch(busy(), reply("```json\n" + JSON.stringify(notice) + "\n```"));
    expect((await llm.readNotice(photo))?.petitioner).toBe("Ram Prasad");
    expect(first.bodies.map((b) => b.model)).toEqual(["first/model:free", "second/model:free"]);

    // Left-out keys count as null; a wrong value does not pass.
    const sparse = Object.fromEntries(Object.entries(notice).filter(([, v]) => v !== null));
    mockFetch(reply('{"legible":"maybe"}'), reply(JSON.stringify(sparse)));
    expect((await llm.readNotice(photo))?.district).toBe("Patna");
  });

  it("starts the next model when the first is slow, and takes the first answer", async () => {
    vi.useFakeTimers();
    try {
      const models: string[] = [];
      vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
        models.push(JSON.parse(String(init.body)).model);
        return models.length === 1 ? new Promise(() => {}) : Promise.resolve(reply(JSON.stringify(notice)));
      });
      const out = llm.readNotice(photo);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(models).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(models).toEqual(["first/model:free", "second/model:free"]);
      expect((await out)?.petitioner).toBe("Ram Prasad");
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads an order with one request and explains it with the Order Reader, not the model", async () => {
    const order = { ...notice, kind: "order", order_text: "Time allowed for W.S. subject to cost of Rs. 500/- to be paid to the plaintiff." };
    const { fn } = mockFetch(reply(JSON.stringify(order)));
    const t = await runTurn({ sessionId: `or-${Math.random()}`, channel: "web", image: photo, lang: "hi" });
    expect(t.kind).toBe("order_explained");
    expect(t.meta.groundedBy).toBe("template");
    expect(t.text).toContain("₹500");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("when every model fails, the person is asked to try again, not told a key is missing", async () => {
    mockFetch();
    const t = await runTurn({ sessionId: `or-${Math.random()}`, channel: "web", image: photo, lang: "en" });
    expect(t.kind).toBe("photo_unavailable");
    expect(t.text).toBe(phrases("en").photoFailed);
  });

  it("by default spends requests on photos only", async () => {
    expect([llm.available("photo"), llm.available("understand"), llm.available("explain")]).toEqual([true, false, false]);
    const { fn } = mockFetch();
    await runTurn({ sessionId: `or-${Math.random()}`, channel: "web", text: "Ram Prasad versus Shyam Lal, Patna", source: "typed" });
    expect(fn).not.toHaveBeenCalled();

    process.env.OPENROUTER_USE = "photo,understand";
    reloadConfig();
    expect(llm.available("understand")).toBe(true);
  });

  it("finds JSON inside extra words and rejects replies without it", () => {
    expect(jsonIn('Here it is: {"a":{"b":1}} Done.')).toEqual({ a: { b: 1 } });
    expect(() => jsonIn("Sorry, I can't.")).toThrow();
  });
});
