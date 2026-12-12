// Is someone speaking? Listening for a person, not the room: one loud frame
// (a door, a cough, a click) is not speech; about a fifth of a second of
// voice is, so a short "haan" still counts. The first moments set how loud
// the room is, and a steady sound (a fan, traffic) slowly raises the bar.

type Options = {
  /** The room is measured over this first stretch. */
  calibrateMs?: number;
  /** Voice needed, in total, before it counts as speech. */
  minVoiceMs?: number;
  /** Quiet after speech that ends the turn. */
  endSilenceMs?: number;
  /** Nothing said by then: stop listening. */
  giveUpMs?: number;
  /** The longest turn. */
  maxMs?: number;
};

export type VoiceDetector = {
  /** Give the latest level (RMS, 0–1) at time `now` (ms); "stop" when listening should end. */
  push(level: number, now: number): "listening" | "stop";
  readonly heard: boolean;
  /** Once the room is measured: whether it is louder than this detector can see past (a hall). */
  readonly noisy: boolean | undefined;
};

/** Louder than this always counts as voice, whatever the room; quieter never does. */
const FLOOR = 0.015;
/** A room measured while someone was already talking must not set the bar out of reach. */
const CEILING = 0.06;
/**
 * A room this loud (measured before anyone speaks) puts the bar at its
 * ceiling, where neighbours' talk counts as speech: hold-to-talk instead.
 */
export const NOISY_ROOM = CEILING / 3;

export function voiceDetector(started: number, { calibrateMs = 300, minVoiceMs = 200, endSilenceMs = 1400, giveUpMs = 7000, maxMs = 20_000 }: Options = {}): VoiceDetector {
  let room = 0;
  let samples = 0;
  let voiced = 0;
  let heard = false;
  let last = started;
  let lastVoice = started;
  let measured = false;
  let noisy: boolean | undefined;
  return {
    get heard() {
      return heard;
    },
    get noisy() {
      return noisy;
    },
    push(level, now) {
      // A paused tab can skip frames: one frame never counts for more than 100 ms.
      const dt = Math.min(100, Math.max(0, now - last));
      last = now;
      if (now - started < calibrateMs) {
        room = (room * samples + level) / (samples + 1);
        samples++;
        return "listening";
      }
      if (!measured) {
        measured = true;
        noisy = samples > 0 && room >= NOISY_ROOM;
      }
      const bar = Math.max(FLOOR, Math.min(room * 3, CEILING));
      if (level > bar) {
        voiced += dt;
        lastVoice = now;
        if (voiced >= minVoiceMs) heard = true;
      } else {
        // Steady background slowly raises the bar; short bursts fade before they add up.
        room = room * 0.995 + level * 0.005;
        if (!heard) voiced = Math.max(0, voiced - dt / 2);
      }
      if (heard && now - lastVoice > endSilenceMs) return "stop";
      if (!heard && now - started > giveUpMs) return "stop";
      if (now - started > maxMs) return "stop";
      return "listening";
    },
  };
}
