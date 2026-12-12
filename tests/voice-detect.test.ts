// Listening for a person, not the room: a cough, a door or a click is not
// speech; a short "haan" is; a steady fan raises the bar instead of counting.

import { describe, expect, it } from "vitest";
import { voiceDetector } from "@/components/app/voice-detect";

/** Feed levels frame by frame (16 ms apart) until the detector stops or the plan runs out. */
function run(plan: [ms: number, level: number][]) {
  const vd = voiceDetector(0);
  let t = 0;
  for (const [ms, level] of plan) {
    for (const end = t + ms; t < end; t += 16) if (vd.push(level, t) === "stop") return { heard: vd.heard, stoppedAt: t };
  }
  return { heard: vd.heard, stoppedAt: undefined };
}

const QUIET = 0.003;
const VOICE = 0.08;

describe("hearing speech", () => {
  it("a door or a cough (one short burst) is not speech", () => {
    const r = run([[400, QUIET], [60, 0.3], [8000, QUIET]]);
    expect(r.heard).toBe(false);
    expect(r.stoppedAt).toBeGreaterThanOrEqual(7000);
  });

  it("a few clicks spread out never add up to speech", () => {
    const r = run([[400, QUIET], [48, 0.2], [600, QUIET], [48, 0.2], [600, QUIET], [48, 0.2], [600, QUIET], [48, 0.2], [6000, QUIET]]);
    expect(r.heard).toBe(false);
  });

  it("a short 'haan' is speech, and listening ends soon after it", () => {
    const r = run([[400, QUIET], [320, VOICE], [3000, QUIET]]);
    expect(r.heard).toBe(true);
    expect(r.stoppedAt).toBeLessThan(400 + 320 + 1600);
  });

  it("a fan running from the start is not speech, but a voice over it is", () => {
    expect(run([[400, 0.02], [8000, 0.022]]).heard).toBe(false);
    expect(run([[400, 0.02], [500, 0.12], [3000, 0.02]]).heard).toBe(true);
  });

  it("someone who starts talking at once is still heard", () => {
    expect(run([[400, VOICE], [800, VOICE], [3000, QUIET]]).heard).toBe(true);
  });

  it("never listens past the longest turn", () => {
    expect(run([[400, QUIET], [30_000, VOICE]]).stoppedAt).toBeLessThanOrEqual(20_016);
  });
});

describe("measuring the room", () => {
  const measure = (room: number) => {
    const vd = voiceDetector(0);
    for (let t = 0; t <= 320; t += 16) vd.push(room, t);
    return vd.noisy;
  };
  it("a quiet room is not noisy; a hall is", () => {
    expect(measure(0.003)).toBe(false);
    expect(measure(0.05)).toBe(true);
  });
  it("isn't known before the room is measured", () => {
    expect(voiceDetector(0).noisy).toBeUndefined();
  });
});
