// Spoken commands: "Tamil mein bolo" switches the language, "नया केस" starts
// over, and ordinary sentences that merely mention a language do not.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { speech } from "@/adapters";
import { languageCommand, startOverCommand } from "@/core/nlu/commands";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { sessions } from "@/platform/repositories/sessions";
import { runTurn } from "@/services/turn-service";

describe("asking for a language", () => {
  it.each([
    ["Tamil mein bolo", "ta"],
    ["tamil", "ta"],
    ["English please", "en"],
    ["speak in English", "en"],
    ["can you talk in marathi", "mr"],
    ["हिंदी में बोलिए", "hi"],
    ["अंग्रेज़ी में समझाइए", "en"],
    ["தமிழில் பேசுங்கள்", "ta"],
    ["మాట్లాడండి తెలుగులో", "te"],
    ["ਪੰਜਾਬੀ ਵਿੱਚ ਗੱਲ ਕਰੋ", "pa"],
    ["bhasha badlo gujarati", "gu"],
  ])("%s", (text, lang) => {
    expect(languageCommand(text)).toBe(lang);
  });

  it.each([
    "My case is in the Tamil Nadu High Court",
    "मुझे अंग्रेज़ी नहीं आती",
    "I don't understand English",
    "Ram Prasad vs Shyam Lal Patna",
    "Hindi mein bolo, English nahi",
    "Sita Devi vs Mohan Yadav, Bangla Sahib road, Delhi district court",
    "कब है अगली तारीख",
  ])("not a request: %s", (text) => {
    expect(languageCommand(text)).toBeNull();
  });
});

describe("starting over", () => {
  it.each(["start again", "New case", "नया केस", "शुरू से", "naya case dekhna hai"])("%s", (text) => {
    expect(startOverCommand(text)).toBe(true);
  });
  it.each(["फिर से", "repeat", "my new case number is BRPT010012342023", "start again from the beginning please and explain"])("not: %s", (text) => {
    expect(startOverCommand(text)).toBe(false);
  });
});

describe("in a conversation", () => {
  beforeEach(async () => {
    for (const k of Object.keys(process.env)) if (/_API_KEY$/.test(k)) delete process.env[k];
    reloadConfig();
    await useMemoryDbForTests();
  });
  afterEach(() => vi.restoreAllMocks());

  it("a spoken 'Tamil mein bolo' switches to Tamil, keeps it, and greets in Tamil", async () => {
    vi.spyOn(speech, "transcribe").mockResolvedValue({ value: { text: "Tamil mein bolo", lang: "hi" }, provider: "sarvam" } as never);
    const t = await runTurn({ sessionId: "vc-1", channel: "telegram", audio: { data: Buffer.from("ogg"), mimeType: "audio/ogg" }, source: "telegram" });
    expect(t.lang).toBe("ta");
    expect(t.text).toMatch(/[஀-௿]/);
    expect(await sessions.get("vc-1")).toMatchObject({ lang: "ta", langPinned: true });
  });

  it("'नया केस' forgets the case in hand", async () => {
    await runTurn({ sessionId: "vc-2", channel: "web", text: "Ram Prasad vs Shyam Lal Patna", lang: "hi" });
    expect((await sessions.get("vc-2"))?.stage).toBe("confirm");
    const t = await runTurn({ sessionId: "vc-2", channel: "web", text: "नया केस" });
    expect(t.kind).not.toBe("confirm");
    expect((await sessions.get("vc-2"))?.stage).toBe("idle");
  });
});
