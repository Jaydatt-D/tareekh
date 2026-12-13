// The app's smaller helpers say everything in all ten languages: undo, the
// offline note, the two mics' labels, reading aloud, larger text, the first
// visit's three steps, and the ready-made notes a lawyer sends a client.

import { describe, expect, it } from "vitest";
import { LANG_CODES } from "@/core/domain/types";
import { NOTE_TEMPLATES, NOTE_TEXT, UX_WORDS } from "@/core/i18n/ux-words";
import { telegramBody } from "@/services/telegram-service";

const SCRIPT: Record<string, RegExp> = {
  hi: /[ऀ-ॿ]/,
  mr: /[ऀ-ॿ]/,
  bn: /[ঀ-৿]/,
  pa: /[਀-੿]/,
  gu: /[઀-૿]/,
  ta: /[஀-௿]/,
  te: /[ఀ-౿]/,
  kn: /[ಀ-೿]/,
  ml: /[ഀ-ൿ]/,
};

describe("ux words", () => {
  it("has every word, in its own script, for all ten languages", () => {
    for (const lang of LANG_CODES) {
      const w = UX_WORDS[lang];
      const lines = [w.undo, w.undone, w.undoFailed, w.offlineCopy, w.chatMic, w.commandsMic, w.readPage, w.stopReading, w.largerText, w.intro.title, w.intro.done, ...w.intro.steps.flat()];
      expect(w.intro.steps).toHaveLength(3);
      for (const line of lines) {
        expect(line.trim().length, `${lang}: ${line}`).toBeGreaterThan(0);
        if (SCRIPT[lang]) expect(line, `${lang}: ${line}`).toMatch(SCRIPT[lang]);
      }
      // The two mics never share a label.
      expect(w.chatMic).not.toBe(w.commandsMic);
    }
  });

  it("has every ready-made note for every client language", () => {
    for (const lang of LANG_CODES)
      for (const t of NOTE_TEMPLATES) {
        const text = NOTE_TEXT[lang][t.key];
        expect(text.trim().length, `${lang} ${t.key}`).toBeGreaterThan(0);
        if (SCRIPT[lang]) expect(text, `${lang} ${t.key}`).toMatch(SCRIPT[lang]);
      }
  });
});

describe("telegram: what was heard", () => {
  it("starts a voice note's reply with the words as heard, and nothing else's", () => {
    const result = { text: "Your next date is 20 January.", lang: "en" } as never;
    expect(telegramBody(result, { heard: "  when is my   next date " })).toBe("🎙 “when is my next date”\n\nYour next date is 20 January.");
    expect(telegramBody(result)).toBe("Your next date is 20 January.");
    expect(telegramBody(result, { heard: "x".repeat(400) }).startsWith(`🎙 “${"x".repeat(300)}…”`)).toBe(true);
  });
});
