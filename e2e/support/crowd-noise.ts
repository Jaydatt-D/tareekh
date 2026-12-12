// A hall full of people, made up: several voices (a buzzing voice-like source
// through vowel-like resonances, syllables coming and going, nobody near the
// mic), a room's hum and hiss. Written as a WAV for Chrome's fake microphone.

import fs from "node:fs";
import path from "node:path";

const RATE = 16_000;

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A two-pole resonator (a formant). */
function resonator(freq: number, bw: number) {
  const r = Math.exp((-Math.PI * bw) / RATE);
  let y1 = 0;
  let y2 = 0;
  let a1 = 2 * r * Math.cos((2 * Math.PI * freq) / RATE);
  const a2 = -r * r;
  return {
    set(f: number) {
      a1 = 2 * r * Math.cos((2 * Math.PI * f) / RATE);
    },
    step(x: number) {
      const y = (1 - r) * x + a1 * y1 + a2 * y2;
      y2 = y1;
      y1 = y;
      return y;
    },
  };
}

export function crowdNoise(seconds = 40, seed = 7): Float32Array {
  const rnd = mulberry32(seed);
  const n = seconds * RATE;
  const out = new Float32Array(n);
  const VOWELS = [
    [730, 1090],
    [270, 2290],
    [530, 1840],
    [570, 840],
    [300, 870],
    [660, 1720],
  ];
  // Distant talkers.
  for (let v = 0; v < 10; v++) {
    const f0 = 95 + rnd() * 160;
    const f1 = resonator(500, 90);
    const f2 = resonator(1500, 120);
    let phase = 0;
    let syllableLeft = 0;
    let env = 0;
    let target = 0;
    const gain = 0.5 + rnd() * 0.5;
    for (let i = 0; i < n; i++) {
      if (syllableLeft-- <= 0) {
        syllableLeft = Math.floor(RATE * (0.12 + rnd() * 0.18));
        const vow = VOWELS[Math.floor(rnd() * VOWELS.length)];
        f1.set(vow[0] * (0.9 + rnd() * 0.2));
        f2.set(vow[1] * (0.9 + rnd() * 0.2));
        // Pauses between phrases.
        target = rnd() < 0.25 ? 0 : 0.6 + rnd() * 0.4;
      }
      env += (target - env) * 0.002;
      const pitch = f0 * (1 + 0.04 * Math.sin((2 * Math.PI * 4 * i) / RATE + v));
      phase += pitch / RATE;
      let src = 0;
      if (phase >= 1) {
        phase -= 1;
        src = 1;
      }
      const voiced = f1.step(src) * 3 + f2.step(src) * 2 + (rnd() - 0.5) * 0.02;
      out[i] += voiced * env * gain;
    }
  }
  // The room: a low hum and some hiss.
  let brown = 0;
  for (let i = 0; i < n; i++) {
    brown = (brown + (rnd() - 0.5) * 0.02) * 0.995;
    out[i] += brown * 2 + (rnd() - 0.5) * 0.02 + 0.01 * Math.sin((2 * Math.PI * 100 * i) / RATE);
  }
  // Loud, like a hall heard from a phone held in front of you.
  let peak = 0;
  for (const s of out) peak = Math.max(peak, Math.abs(s));
  for (let i = 0; i < n; i++) out[i] = (out[i] / peak) * 0.6;
  return out;
}

export function writeWav(file: string, samples: Float32Array): void {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 0x7fff), 44 + i * 2));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
}

/** The crowd as a WAV file (made once), for --use-file-for-fake-audio-capture. */
export function crowdWav(dir: string): string {
  const file = path.join(dir, "crowd-noise.wav");
  if (!fs.existsSync(file)) writeWav(file, crowdNoise());
  return file;
}
