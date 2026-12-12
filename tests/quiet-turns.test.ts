// The mic loop, server side: when the mic opened by itself and heard only
// the room, the turn comes back silent. No "say that again", no failure
// counted, no language switch, nothing in the turn log. A person speaking
// still gets a real answer, and a tapped turn still gets "say that again".

import { beforeEach, describe, expect, it } from "vitest";
import { useMemoryDbForTests } from "@/platform/db";
import { runTurn } from "@/services/turn-service";
import { turns } from "@/platform/repositories/turns";
import { noiseTranscript } from "@/core/speech/noise-transcript";

let n = 0;
const sid = () => `quiet-${++n}-${Date.now()}`;

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_/.test(k)) delete process.env[k];
  await useMemoryDbForTests();
});

describe("noise transcripts", () => {
  it.each([
    ["", "empty"],
    ["…", "empty"],
    ["umm", "filler"],
    ["Hmm. Uh.", "filler"],
    ["हम्म", "filler"],
    ["Thank you.", "made_up"],
    ["Thanks for watching!", "made_up"],
    ["you", "made_up"],
    ["Please subscribe to my channel", "made_up"],
    ["[Music]", "made_up"],
    ["धन्यवाद।", "made_up"],
    ["चैनल को सब्सक्राइब करें", "made_up"],
    ["நன்றி", "made_up"],
    ["ಧನ್ಯವಾದಗಳು", "made_up"],
  ])("%j is noise (%s)", (text, reason) => {
    expect(noiseTranscript(text)).toBe(reason);
  });

  it.each(["haan", "ok", "no", "ji", "हाँ", "नहीं", "5", "thank you, when is my next date?", "Ram Prasad versus Shyam Lal"])("%j is a person", (text) => {
    expect(noiseTranscript(text)).toBeNull();
  });

  it("a recognizer that says it was guessing is noise", () => {
    expect(noiseTranscript("ram prasad", 0.2)).toBe("low_confidence");
    expect(noiseTranscript("ram prasad", 0.8)).toBeNull();
  });
});

describe("a turn the mic opened by itself", () => {
  it("with nothing said comes back silent and changes nothing", async () => {
    const s = sid();
    const before = await runTurn({ sessionId: s, channel: "web", text: "Mera Patna civil court mein case hai, Ram Prasad versus Shyam Lal", source: "browser" });
    expect(before.kind).toBe("confirm");
    expect(before.lang).toBe("hi");
    const logged = (await turns.list({ limit: 200 })).length;

    for (const text of ["", "Thank you.", "umm", "you"]) {
      const t = await runTurn({ sessionId: s, channel: "web", text, source: "browser", auto: true });
      expect(t.kind).toBe("silent");
      expect(t.text).toBe("");
      expect(t.expectsReply).toBe(false);
      // Still Hindi: "Thank you." did not switch it to English.
      expect(t.lang).toBe("hi");
    }
    expect((await turns.list({ limit: 200 })).length).toBe(logged);

    // The question asked before the noise is still the question.
    const yes = await runTurn({ sessionId: s, channel: "web", text: "haan", source: "browser", auto: true });
    expect(yes.kind).toBe("answer");
    expect(yes.card?.cnr).toBe("BRPT010012342023");
  });

  it("counts no failures: a later tapped miss is still the first", async () => {
    const s = sid();
    await runTurn({ sessionId: s, channel: "web", text: "", source: "browser", auto: true });
    await runTurn({ sessionId: s, channel: "web", text: "uh", source: "browser", auto: true });
    const tapped = await runTurn({ sessionId: s, channel: "web", text: "…", source: "browser" });
    expect(tapped.kind).toBe("retry");
    // The first miss says "say that again"; only a second suggests a photo.
    const second = await runTurn({ sessionId: s, channel: "web", text: "", source: "browser" });
    expect(second.text).not.toBe(tapped.text);
  });

  it("drops a low-confidence guess from the browser's recognizer", async () => {
    const t = await runTurn({ sessionId: sid(), channel: "web", text: "Govind Rao", source: "browser", auto: true, confidence: 0.1 });
    expect(t.kind).toBe("silent");
  });

  it("still answers a person who really spoke", async () => {
    const t = await runTurn({ sessionId: sid(), channel: "web", text: "My CNR number is B R P T zero one double zero one two three four two zero two three", source: "browser", auto: true });
    expect(t.kind).toBe("confirm");
  });

  it("a tapped turn with nothing said still gets 'say that again'", async () => {
    const t = await runTurn({ sessionId: sid(), channel: "web", text: "Thank you.", source: "browser" });
    expect(t.kind).not.toBe("silent");
  });
});
