// The ten languages: every piece of text exists in each, and a whole
// conversation works in each of the five added later (Telugu, Gujarati,
// Kannada, Malayalam, Punjabi) with no keys, start to finish.

import { beforeEach, describe, expect, it } from "vitest";
import { LANG_CODES, type Lang, type StageCode } from "@/core/domain/types";
import { phrases } from "@/core/i18n/phrases";
import { ui } from "@/core/i18n/ui";
import { detectLang } from "@/core/i18n/languages";
import { STAGES, stageText } from "@/core/lexicon/stages";
import { understandByRules } from "@/core/nlu/rules";
import { cnrFromSpeech } from "@/core/cnr/cnr";
import { toLatin } from "@/core/resolve/phonetic";
import { DEMO_UTTERANCES } from "@/adapters/courts/sample-data";
import { useMemoryDbForTests } from "@/platform/db";
import { runTurn } from "@/services/turn-service";

const SCRIPT: Record<Lang, RegExp> = {
  hi: /[ऀ-ॿ]/,
  mr: /[ऀ-ॿ]/,
  en: /[a-z]/i,
  bn: /[ঀ-৿]/,
  ta: /[஀-௿]/,
  te: /[ఀ-౿]/,
  gu: /[઀-૿]/,
  kn: /[ಀ-೿]/,
  ml: /[ഀ-ൿ]/,
  pa: /[਀-੿]/,
};

describe("translation completeness", () => {
  for (const lang of LANG_CODES) {
    it(`${lang}: every phrase, label and stage is present and in its own script`, () => {
      const p = phrases(lang);
      for (const [key, value] of Object.entries(p)) {
        if (typeof value === "string") {
          expect(value.length, `${lang}.${key}`).toBeGreaterThan(0);
          if (lang !== "en" && key !== "photoKeyNotSet") expect(SCRIPT[lang].test(value), `${lang}.${key} script`).toBe(true);
        }
      }
      // Templated phrases produce text in the language too.
      expect(SCRIPT[lang].test(p.next("x", "y"))).toBe(true);
      expect(SCRIPT[lang].test(p.journey(3, 8, "z"))).toBe(true);

      const l = ui(lang);
      expect(l.followUps.length).toBe(3);
      expect(SCRIPT[lang].test(l.tapToSpeak)).toBe(true);

      for (const code of Object.keys(STAGES) as StageCode[]) {
        const t = stageText(code, lang);
        for (const field of ["name", "means", "next", "last"] as const) {
          expect(t[field], `${lang}.${code}.${field}`).toBeTruthy();
          if (lang !== "en" && code !== "lok_adalat") expect(SCRIPT[lang].test(t[field]), `${lang}.${code}.${field} script`).toBe(true);
        }
      }
    });
  }

  it("no two languages share a stage explanation (nothing was copy-pasted untranslated)", () => {
    const seen = new Map<string, Lang>();
    for (const lang of LANG_CODES) {
      for (const code of Object.keys(STAGES) as StageCode[]) {
        const means = stageText(code, lang).means;
        // Hindi and Marathi share a script, so collisions are only checked across scripts.
        const prev = seen.get(means);
        if (prev && !(["hi", "mr"].includes(prev) && ["hi", "mr"].includes(lang))) throw new Error(`${lang}.${code} repeats ${prev}`);
        seen.set(means, lang);
      }
    }
  });
});

describe("understanding in the five added languages", () => {
  const cases: [Lang, string, string][] = [
    ["te", "అవును", "yes"],
    ["te", "కాదు", "no"],
    ["gu", "હા", "yes"],
    ["gu", "ના", "no"],
    ["kn", "ಹೌದು", "yes"],
    ["kn", "ಇಲ್ಲ", "no"],
    ["ml", "അതെ", "yes"],
    ["ml", "അല്ല", "no"],
    ["pa", "ਹਾਂ ਜੀ", "yes"],
    ["pa", "ਨਹੀਂ", "no"],
  ];
  for (const [lang, text, intent] of cases) {
    it(`${lang}: "${text}" at the read-back is ${intent}`, () => {
      expect(understandByRules(text, "confirm", lang).intent).toBe(intent);
    });
  }

  it("each follow-up chip sentence is understood as the follow-up it stands for", () => {
    const want = { last: "ask_last", next_step: "ask_next_step", journey: "ask_journey" } as const;
    for (const lang of LANG_CODES) {
      for (const chip of ui(lang).followUps) {
        const key = chip.key as keyof typeof want;
        if (!(key in want)) continue;
        expect(understandByRules(chip.say, "idle", lang).intent, `${lang} ${chip.key}: ${chip.say}`).toBe(want[key]);
      }
    }
  });

  it("advice requests are caught in every added language", () => {
    for (const [lang, text] of [["te", "నేను గెలుస్తానా"], ["gu", "હું જીતીશ કે નહીં"], ["kn", "ನಾನು ಗೆಲ್ಲುತ್ತೇನಾ"], ["ml", "ഞാൻ ജയിക്കുമോ"], ["pa", "ਕੀ ਮੈਂ ਜਿੱਤਾਂਗਾ"]] as [Lang, string][]) {
      expect(understandByRules(text, "idle", lang).intent, lang).toBe("advice");
    }
  });

  it("detects each script", () => {
    expect(detectLang("నా కేసు")).toBe("te");
    expect(detectLang("મારો કેસ")).toBe("gu");
    expect(detectLang("ನನ್ನ ಕೇಸ್")).toBe("kn");
    expect(detectLang("എന്റെ കേസ്")).toBe("ml");
    expect(detectLang("ਮੇਰਾ ਕੇਸ")).toBe("pa");
  });

  it("decodes a case number read out in Telugu and Punjabi digits", () => {
    expect(cnrFromSpeech("T S H Y సున్నా ఒకటి సున్నా సున్నా నాలుగు ఐదు రెండు ఒకటి రెండు సున్నా రెండు రెండు").cnr).toBe("TSHY010045212022");
    expect(cnrFromSpeech("P B L D ਸਿਫ਼ਰ ਇੱਕ ਸਿਫ਼ਰ ਸਿਫ਼ਰ ਦੋ ਦੋ ਸਿਫ਼ਰ ਅੱਠ ਦੋ ਸਿਫ਼ਰ ਦੋ ਚਾਰ").cnr).toBe("PBLD010022082024");
  });

  it("transliterates the five new scripts for name matching", () => {
    expect(toLatin("సుబ్బయ్య")).toBe("subbayya");
    expect(toLatin("રમેશ પટેલ")).toBe("ramesh patel");
    expect(toLatin("ಶಿವಣ್ಣ")).toBe("shivanna");
    expect(toLatin("രാജൻ")).toBe("rajan");
    expect(toLatin("ਸਿੰਘ")).toBe("singh");
  });
});

describe("a whole conversation in each added language (no keys)", () => {
  beforeEach(async () => {
    for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_/.test(k)) delete process.env[k];
    await useMemoryDbForTests();
  });

  const yes: Record<string, string> = { te: "అవును", gu: "હા", kn: "ಹೌದು", ml: "അതെ", pa: "ਹਾਂ ਜੀ" };
  for (const lang of ["te", "gu", "kn", "ml", "pa"] as Lang[]) {
    it(`${lang}: describe → read back → yes → answer in ${lang}`, async () => {
      const demo = DEMO_UTTERANCES.find((d) => d.lang === lang)!;
      const s = `lang-${lang}-${Date.now()}`;
      const t1 = await runTurn({ sessionId: s, channel: "web", text: demo.text, source: "browser" });
      expect(t1.kind).toBe("confirm");
      expect(t1.lang).toBe(lang);
      expect(SCRIPT[lang].test(t1.text)).toBe(true);

      const t2 = await runTurn({ sessionId: s, channel: "web", text: yes[lang], source: "browser" });
      expect(t2.kind).toBe("answer");
      expect(t2.lang).toBe(lang);
      expect(SCRIPT[lang].test(t2.text)).toBe(true);
      expect(t2.card?.journey.steps.length).toBeGreaterThan(5);
      expect(t2.meta.groundedBy).toBe("template");

      const t3 = await runTurn({ sessionId: s, channel: "web", text: ui(lang).followUps[0].say, source: "browser" });
      expect(t3.kind).toBe("follow_up");
    });
  }
});

// Every "things to try" sentence on the home screen must find its sample
// case, in its own language, and each language with enough samples offers
// at least three, so nobody is shown sentences in a language they didn't pick.
describe("home screen sample sentences", () => {
  beforeEach(async () => {
    for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_/.test(k)) delete process.env[k];
    await useMemoryDbForTests();
  });

  it.each(DEMO_UTTERANCES.map((d, i) => [i, d.lang, d.text] as const))("sample %i (%s) finds its case: %s", async (_i, lang, text) => {
    const t = await runTurn({ sessionId: `demo-${Date.now()}-${Math.random()}`, channel: "web", text, source: "browser" });
    expect(t.kind).toBe("confirm");
    expect(t.lang).toBe(lang);
  });

  it("Hindi and English each have at least three", () => {
    for (const lang of ["hi", "en"] as const) expect(DEMO_UTTERANCES.filter((d) => d.lang === lang).length).toBeGreaterThanOrEqual(3);
  });
});
