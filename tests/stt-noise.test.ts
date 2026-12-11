// Background noise is not a message: sound labels from speech-to-text are
// dropped, and a service that heard no words ends the search (no second paid
// service asked to guess). Keys are fake and fetch is mocked: nothing is paid.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { speech } from "@/adapters";
import { elevenStt } from "@/adapters/stt/providers";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { resetRegistryStats } from "@/platform/registry";
import { runTurn } from "@/services/turn-service";

const KEYS = ["SARVAM_API_KEY", "ELEVENLABS_API_KEY", "STT_ORDER"];
// A WAV long enough to count as sound (over 0.3 s of 16 kHz samples).
const audio = { data: Buffer.alloc(20_000, 1), mimeType: "audio/wav" };

type Sent = { url: string; form: FormData };
function mockFetch(answer: (url: string) => object) {
  const sent: Sent[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      sent.push({ url, form: init.body as FormData });
      return new Response(JSON.stringify(answer(url)), { status: 200 });
    }),
  );
  return sent;
}

beforeEach(async () => {
  process.env.SARVAM_API_KEY = "sv-test";
  process.env.ELEVENLABS_API_KEY = "el-test";
  process.env.STT_ORDER = "sarvam,elevenlabs";
  reloadConfig();
  resetRegistryStats();
  await useMemoryDbForTests();
});
afterEach(() => {
  for (const k of KEYS) delete process.env[k];
  reloadConfig();
  vi.unstubAllGlobals();
});

describe("background noise", () => {
  it("a sound label is not the person's words", async () => {
    mockFetch(() => ({ text: "(background noise)", language_code: "hin" }));
    expect((await elevenStt.transcribe(audio, { keywords: [] }))?.text).toBe("");
    mockFetch(() => ({ text: "(music) haan ji [noise]", language_code: "hin" }));
    expect((await elevenStt.transcribe(audio, { keywords: [] }))?.text).toBe("haan ji");
  });

  it("ElevenLabs is asked not to label sounds at all", async () => {
    const sent = mockFetch(() => ({ text: "haan ji", language_code: "hin" }));
    await elevenStt.transcribe(audio, { keywords: [] });
    expect(sent[0].form.get("tag_audio_events")).toBe("false");
  });

  it("no words from the first service: the second is not paid to guess", async () => {
    const sent = mockFetch((url) => (url.includes("sarvam") ? { transcript: "", language_code: null } : { text: "(background noise)" }));
    const res = await speech.transcribe(audio, { keywords: [] });
    expect(res?.value.text).toBe("");
    expect(sent.map((s) => new URL(s.url).host)).toEqual(["api.sarvam.ai"]);
  });

  it("a noise-only recording asks again, with nothing shown as said", async () => {
    mockFetch(() => ({ transcript: "(noise)", language_code: "hi-IN" }));
    const r = await runTurn({ sessionId: "noise-only", channel: "web", audio, lang: "en" });
    expect(r.transcript ?? "").toBe("");
    expect(r.kind).not.toBe("answer");
  });
});
