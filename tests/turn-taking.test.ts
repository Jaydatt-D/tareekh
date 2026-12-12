// When the mic reopens by itself, and when it must not: the rules that keep
// a noisy room from looping (noise, "say that again", the mic again, noise).

import { describe, expect, it } from "vitest";
import {
  afterListen,
  afterTap,
  HANDS_FREE_IDLE_MS,
  initialTurnTaking,
  looksLikeHeadset,
  MAX_AUTO_MISSES,
  NO_RELISTEN_KINDS,
  RELISTEN_DELAY_MS,
  shouldRelisten,
  tapToTalk,
} from "@/components/app/turn-taking";

const question = { spoken: "done" as const, expectsReply: true };

describe("re-listening", () => {
  it("reopens after a real answer that asks something, in hands-free", () => {
    const s = afterListen(initialTurnTaking("hands_free", 0), "spoke", false, 1000);
    expect(shouldRelisten(s, question, 2000)).toBe(true);
    expect(RELISTEN_DELAY_MS).toBe(700);
  });

  it("never reopens in hold-to-talk", () => {
    const s = afterListen(initialTurnTaking("hold", 0), "spoke", false, 1000);
    expect(shouldRelisten(s, question, 2000)).toBe(false);
  });

  it("doesn't reopen when the reply asks nothing, was cut short or couldn't play", () => {
    const s = afterListen(initialTurnTaking("hands_free", 0), "spoke", false, 1000);
    expect(shouldRelisten(s, { spoken: "done", expectsReply: false }, 2000)).toBe(false);
    expect(shouldRelisten(s, { spoken: "stopped", expectsReply: true }, 2000)).toBe(false);
    expect(shouldRelisten(s, { spoken: "blocked", expectsReply: true }, 2000)).toBe(false);
  });

  it("'say that again', 'no case found' and help offers are spoken but don't reopen the mic", () => {
    const s = afterListen(initialTurnTaking("hands_free", 0), "spoke", false, 1000);
    for (const kind of ["retry", "not_found", "assist_offer"]) {
      expect(NO_RELISTEN_KINDS.has(kind)).toBe(true);
      expect(shouldRelisten(s, { ...question, noRelisten: NO_RELISTEN_KINDS.has(kind) }, 2000)).toBe(false);
    }
    expect(NO_RELISTEN_KINDS.has("confirm")).toBe(false);
  });

  it("doesn't reopen after a turn that heard no one (only noise)", () => {
    let s = afterListen(initialTurnTaking("hands_free", 0), "spoke", false, 1000);
    s = afterListen(s, "no_speech", true, 2000);
    expect(shouldRelisten(s, question, 3000)).toBe(false);
  });

  it("stops reopening after two automatic turns in a row with no real speech, and says 'Tap to talk'", () => {
    let s = afterListen(initialTurnTaking("hands_free", 0), "spoke", false, 0);
    for (let i = 0; i < MAX_AUTO_MISSES; i++) {
      expect(tapToTalk(s, 1000)).toBe(false);
      s = afterListen(s, "no_speech", true, 1000 + i);
    }
    expect(s.autoMisses).toBe(2);
    expect(tapToTalk(s, 2000)).toBe(true);
    // Even after another real-looking reply, the mic waits for a tap.
    expect(shouldRelisten({ ...s, lastTurnReal: true }, question, 2000)).toBe(false);
    // A tap starts the count again.
    s = afterListen(afterTap(s, 3000), "spoke", false, 3000);
    expect(shouldRelisten(s, question, 4000)).toBe(true);
    expect(tapToTalk(s, 4000)).toBe(false);
  });

  it("a miss after a tap doesn't count as an automatic one", () => {
    const s = afterListen(initialTurnTaking("hands_free", 0), "no_speech", false, 100);
    expect(s.autoMisses).toBe(0);
  });

  it("hands-free ends after two idle minutes", () => {
    const s = afterListen(initialTurnTaking("hands_free", 0), "spoke", false, 0);
    expect(shouldRelisten(s, question, HANDS_FREE_IDLE_MS - 1)).toBe(true);
    expect(shouldRelisten(s, question, HANDS_FREE_IDLE_MS + 1)).toBe(false);
    expect(tapToTalk(s, HANDS_FREE_IDLE_MS + 1)).toBe(true);
  });
});

describe("headsets", () => {
  it("knows a headset from its name, and a phone speaker isn't one", () => {
    expect(looksLikeHeadset(["Default - Speakers (Realtek)", "AirPods Pro"])).toBe(true);
    expect(looksLikeHeadset(["Wired Headset"])).toBe(true);
    expect(looksLikeHeadset(["Speaker", "Microphone Array"])).toBe(false);
    expect(looksLikeHeadset([""])).toBe(false);
  });
});
