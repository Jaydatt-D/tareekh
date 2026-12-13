// The photo allowance, the sample order, saved answers for offline use, and
// speech sent inside the reply.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm, speech } from "@/adapters";
import { POST as turnRoute } from "@/app/api/v1/turn/route";
import { GET as packRoute } from "@/app/api/v1/offline-pack/route";
import { offlineKey } from "@/core/offline-key";
import { phrases } from "@/core/i18n/phrases";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { audioStore } from "@/platform/repositories/audio";
import { turns } from "@/platform/repositories/turns";
import { runTurn } from "@/services/turn-service";
import { signedIn } from "./support/sign-in";

const photo = (n: number) => ({ data: Buffer.from(`photo-${n}`), mediaType: "image/jpeg" });
const reading = { legible: true, kind: "order" as const, lang: "en" as const, orderText: "Time allowed for W.S. subject to cost of Rs. 500/- to be paid to the plaintiff." };

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
  vi.spyOn(llm, "available").mockImplementation((job) => job === "photo");
});
afterEach(() => vi.restoreAllMocks());

describe("the photo allowance", () => {
  it("reads the same photo once, even from another person", async () => {
    const read = vi.spyOn(llm, "readNotice").mockResolvedValue({ ...reading, provider: "cloudflare" });
    const a = await runTurn({ sessionId: "photo-once-1", channel: "web", image: photo(1), lang: "en" });
    const b = await runTurn({ sessionId: "photo-once-2", channel: "web", image: photo(1), lang: "en" });
    expect(read).toHaveBeenCalledTimes(1);
    expect(b.text).toBe(a.text);
    expect(b.meta.providers.understand).toContain("saved reading");
  });

  it("limits new photos per person, and saved ones stay free", async () => {
    vi.spyOn(llm, "readNotice").mockResolvedValue({ ...reading });
    const kinds: string[] = [];
    for (let n = 0; n < 6; n++) kinds.push((await runTurn({ sessionId: "photo-limit-1", channel: "web", image: photo(100 + n), lang: "en" })).kind);
    expect(kinds.slice(0, 5)).toEqual(Array(5).fill("order_explained"));
    const sixth = await runTurn({ sessionId: "photo-limit-1", channel: "web", image: photo(200), lang: "en" });
    expect(sixth).toMatchObject({ kind: "photo_unavailable", text: phrases("en").photoLimit });
    expect((await runTurn({ sessionId: "photo-limit-1", channel: "web", image: photo(100), lang: "en" })).kind).toBe("order_explained");
  });

  it("limits new photos per network across people", async () => {
    const read = vi.spyOn(llm, "readNotice").mockResolvedValue({ ...reading });
    for (let n = 0; n < 21; n++) await runTurn({ sessionId: `photo-net-${n}`, channel: "web", image: photo(300 + n), lang: "en", clientKey: "10.0.0.9" });
    expect(read).toHaveBeenCalledTimes(20);
  });
});

describe("the sample order", () => {
  it("is explained with no model, and leads to its case", async () => {
    const read = vi.spyOn(llm, "readNotice");
    const t = await runTurn({ sessionId: "sample-order-1", channel: "web", action: "sample_order", lang: "en" });
    expect(read).not.toHaveBeenCalled();
    expect(t.kind).toBe("order_explained");
    expect(t.text).toContain("₹500");
    expect(t.confirm?.cnr).toBe("BRPT010012342023");
  });
});

describe("saved answers for offline use", () => {
  it("covers the sample conversation and the sample order, without speech or turn log", async () => {
    const tts = vi.spyOn(speech, "synthesize");
    const res = await packRoute(new Request("http://x/api/v1/offline-pack?lang=hi"), {});
    const pack = await res.json();
    expect(pack.lang).toBe("hi");
    const order = pack.answers[offlineKey({ action: "sample_order" })!];
    expect(order.confirm.cnr).toBe("BRPT010012342023");
    const yes = pack.answers[offlineKey({ action: "yes" }, "BRPT010012342023")!];
    expect(yes.kind).toBe("answer");
    expect(yes.speech).toEqual({ engine: "browser" });
    for (const f of yes.followUps ?? []) expect(pack.answers[offlineKey({ text: f.say })!], f.say).toBeTruthy();
    expect(tts).not.toHaveBeenCalled();
    expect(await turns.list({ limit: 100 })).toEqual([]);
  });

  it("finds an answer whatever the spacing and punctuation", () => {
    expect(offlineKey({ text: "  Ram Prasad vs. Shyam Lal, Patna " })).toBe(offlineKey({ text: "ram prasad vs shyam lal patna" }));
    expect(offlineKey({ action: "yes" })).toBeUndefined();
  });
});

describe("speech inside the reply", () => {
  it("sends the audio itself, so no other server has to find it", async () => {
    vi.spyOn(speech, "serverTtsAvailable").mockReturnValue(true);
    vi.spyOn(speech, "synthesize").mockImplementation(async (text) => {
      const id = `a${String(text.length).padStart(39, "0")}`;
      await audioStore.put(id, Buffer.from("ID3-fake-mp3"), "audio/mpeg", null);
      return { id, url: `/api/audio/${id}`, provider: "x", cached: false, ms: 1 };
    });
    const { cookie } = await signedIn("inline-audio-1");
    const form = new FormData();
    form.set("text", "Ram Prasad vs Shyam Lal Patna");
    form.set("source", "browser"); // said into the mic, so the reply is spoken
    form.set("lang", "en");
    const body = await (await turnRoute(new Request("http://x/api/v1/turn", { method: "POST", body: form, headers: { cookie } }), {})).json();
    expect(body.speech.url).toBe(`data:audio/mpeg;base64,${Buffer.from("ID3-fake-mp3").toString("base64")}`);
  });
});
