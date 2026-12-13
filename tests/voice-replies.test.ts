// Speak only when spoken to: a mic turn gets a spoken reply; a typed turn or
// a tap gets text and a Listen button, which makes the clip only if tapped.
// Clips already stored (fixed phrases) are free and still play.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audioIdFor, speech } from "@/adapters";
import { phrases } from "@/core/i18n/phrases";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { audioStore } from "@/platform/repositories/audio";
import { people } from "@/platform/repositories/people";
import { runTurn } from "@/services/turn-service";
import { POST as speakRoute } from "@/app/api/v1/speak/route";
import { signedIn } from "./support/sign-in";

const saved = { ...process.env };
let made: string[] = [];

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|VOICE_REPLIES$/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
  made = [];
  vi.spyOn(speech, "serverTtsAvailable").mockReturnValue(true);
  vi.spyOn(speech, "synthesize").mockImplementation(async (text, lang) => {
    made.push(text);
    const id = audioIdFor(text, lang);
    return { id, url: `/api/audio/${id}`, provider: "sarvam", cached: false, ms: 5 };
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...saved };
  reloadConfig();
});

const sid = () => `voice-${Math.random().toString(36).slice(2, 12)}`;

describe("web replies", () => {
  it("a typed message gets text and a Listen button, and no paid clip", async () => {
    const r = await runTurn({ sessionId: sid(), channel: "web", text: "Ram Prasad vs Shyam Lal, Patna", source: "typed" });
    expect(r.speech.engine).toBe("on_request");
    expect(r.speech.url).toBeUndefined();
    expect(made).toEqual([]);
  });

  it("a tap gets text and no paid clip", async () => {
    const s = sid();
    await runTurn({ sessionId: s, channel: "web", text: "Ram Prasad vs Shyam Lal, Patna", source: "typed" });
    const r = await runTurn({ sessionId: s, channel: "web", action: "yes" });
    expect(r.speech.engine).toBe("on_request");
    expect(made).toEqual([]);
  });

  it("a spoken message (the mic) gets a spoken reply", async () => {
    const r = await runTurn({ sessionId: sid(), channel: "web", text: "Ram Prasad vs Shyam Lal, Patna", source: "browser" });
    expect(r.speech).toMatchObject({ engine: "server", provider: "sarvam" });
    expect(made).toHaveLength(1);
  });

  it("a fixed phrase already stored is still spoken, for free", async () => {
    const greet = phrases("hi").greet;
    await audioStore.put(audioIdFor(greet, "hi"), Buffer.from([1]), "audio/mpeg", null);
    const r = await runTurn({ sessionId: sid(), channel: "web", action: "reset", lang: "hi" });
    expect(r.text).toBe(greet);
    expect(r.speech).toMatchObject({ engine: "server", provider: "cache" });
    expect(made).toEqual([]);
  });

  it("WEB_VOICE_REPLIES=always speaks typed messages too", async () => {
    process.env.WEB_VOICE_REPLIES = "always";
    reloadConfig();
    const r = await runTurn({ sessionId: sid(), channel: "web", text: "Ram Prasad vs Shyam Lal, Patna", source: "typed" });
    expect(r.speech.engine).toBe("server");
    expect(made).toHaveLength(1);
  });

  it("WhatsApp replies are spoken as before", async () => {
    const r = await runTurn({ sessionId: sid(), channel: "whatsapp", text: "Ram Prasad vs Shyam Lal, Patna", source: "whatsapp", phone: "+919800000002" });
    expect(r.speech.engine).toBe("server");
  });
});

describe("Listen (the speak route)", () => {
  const listen = (cookie: string, body: Record<string, unknown>) =>
    speakRoute(new Request("http://x/api/v1/speak", { method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(body) }), {});
  const person = () => signedIn(`listen-${crypto.randomUUID().slice(0, 8)}`);

  it("makes the clip for that turn only when asked", async () => {
    const { owner, cookie } = await person();
    const r = await runTurn({ sessionId: owner, channel: "web", text: "Ram Prasad vs Shyam Lal, Patna", source: "typed", requestId: "req-listen-1" });
    expect(made).toEqual([]);
    const res = await listen(cookie, { requestId: "req-listen-1" });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { url: string }).url).toMatch(/^\/api\/audio\/[a-f0-9]{40}$/);
    expect(made).toEqual([r.text]);
  });

  it("refuses another account's turn", async () => {
    await runTurn({ sessionId: (await person()).owner, channel: "web", text: "Ram Prasad vs Shyam Lal, Patna", source: "typed", requestId: "req-listen-2" });
    const res = await listen((await person()).cookie, { requestId: "req-listen-2" });
    expect(res.status).toBe(404);
    expect(made).toEqual([]);
  });
});

describe("people's voice preference", () => {
  it("is remembered per conversation", async () => {
    expect(await people.prefersVoice("tg-7")).toBe(false);
    await people.setPrefersVoice("tg-7", true);
    expect(await people.prefersVoice("tg-7")).toBe(true);
    await people.setPrefersVoice("tg-7", false);
    expect(await people.prefersVoice("tg-7")).toBe(false);
  });
});
