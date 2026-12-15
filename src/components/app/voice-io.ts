"use client";

// Everything the browser does with sound.
//
// Listening, two ways:
//   - recordUtterance(): MediaRecorder with echo cancellation, noise
//     suppression and auto gain, encoded on the device as 16 kHz mono WAV for
//     the server's speech-to-text. Whether a person spoke is judged by a
//     neural detector (silero.ts) when it has loaded, else by loudness
//     (voice-detect.ts): a voice, not a cough, a fan or a hall's chatter.
//     Nothing is sent when no one spoke. Two ways to end a turn: by itself
//     after the speaker goes quiet ("auto"), or when the button is let go
//     ("hold", for a noisy room).
//   - browserRecognize(): the browser's own speech recognition, used when no
//     speech key is set on the server (the free floor of the ladder).
//
// Speaking: play server audio when there is a URL, else the browser's voice.

import type { Lang } from "@/core/domain/types";
import { voiceDetector } from "@/components/app/voice-detect";
import { loadSilero, sileroOptions, sileroReady } from "@/components/app/silero";

export type Utterance = {
  wav?: Blob;
  text?: string;
  heardSpeech: boolean;
  durationMs: number;
  /** What judged it: the neural detector, or loudness (its fallback). */
  judge?: "silero" | "loudness";
  /** The browser's own recognizer's confidence (0–1), when it gives one. */
  confidence?: number;
};
export type ListenHandle = { stop: () => void; done: Promise<Utterance> };

type Level = (level: number) => void;

async function openMic() {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
}

function meter(stream: MediaStream, onLevel: Level | undefined) {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  // Measured in the band of a voice: a fan's rumble and a hiss don't count as
  // speaking. (Only the measuring is filtered; the recording is not.)
  const band = (type: BiquadFilterType, hz: number) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    return f;
  };
  const rumble = band("highpass", 120);
  const hiss = band("lowpass", 4000);
  ctx.createMediaStreamSource(stream).connect(rumble).connect(hiss).connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  const rms = () => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    const r = Math.sqrt(sum / buf.length);
    onLevel?.(Math.min(1, r * 14));
    return r;
  };
  return { ctx, rms };
}

export function micSupported(): boolean {
  return typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";
}

export type RecordOptions = {
  onLevel?: Level;
  maxMs?: number;
  /** "auto": the turn ends when the speaker goes quiet. "hold": only when stop() is called (the button let go). */
  end?: "auto" | "hold";
  /** Use the neural detector when it can load (default true). */
  neural?: boolean;
  /** Called once, after the first 300 ms: whether the room is too loud for the loudness detector. */
  onRoom?: (noisy: boolean) => void;
  /** Called when real speech starts (not a misfire): used to stop Tareekh talking over someone. */
  onSpeech?: () => void;
  /** No speech by then: stop listening (auto only). */
  giveUpMs?: number;
};

/**
 * The neural detector gets this long to start before a turn is judged by
 * loudness instead. While it starts, loudness can't end the turn: in a loud
 * hall it takes the crowd for a person. (Usually it's ready at once: the page
 * loads it when idle.)
 */
const NEURAL_START_MS = 3000;

export async function recordUtterance(opts: RecordOptions = {}): Promise<ListenHandle> {
  const end = opts.end ?? "auto";
  const stream = await openMic();
  const { ctx, rms } = meter(stream, opts.onLevel);
  const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m));
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const started = performance.now();
  const maxMs = opts.maxMs ?? (end === "hold" ? 30_000 : 20_000);
  const giveUpMs = opts.giveUpMs ?? 7000;
  // Loudness: always measured (the room, the level drawn on screen, and the fallback judge).
  const loud = voiceDetector(started, { maxMs, giveUpMs: end === "hold" ? maxMs : giveUpMs });
  let roomTold = false;
  let raf = 0;
  let stopped = false;

  // The neural judge, when it loads in time.
  let neural: { heard: boolean; speaking: boolean; lastSpeechEnd: number; destroy: () => void } | null = null;
  let neuralFailed = opts.neural === false;
  let spoke = false;
  const told = () => {
    if (spoke) return;
    spoke = true;
    opts.onSpeech?.();
  };
  if (!neuralFailed) {
    void (async () => {
      const lib = sileroReady() ? await loadSilero() : await Promise.race([loadSilero(), new Promise<null>((r) => setTimeout(() => r(null), NEURAL_START_MS))]);
      if (!lib || stopped) {
        if (!lib) neuralFailed = true;
        return;
      }
      const state = { heard: false, speaking: false, lastSpeechEnd: 0, destroy: () => undefined as void };
      try {
        const vad = await lib.MicVAD.new({
          ...sileroOptions(stream, ctx),
          onSpeechStart: () => {
            state.speaking = true;
          },
          onSpeechRealStart: () => {
            state.heard = true;
            told();
          },
          onVADMisfire: () => {
            state.speaking = false;
          },
          onSpeechEnd: () => {
            state.speaking = false;
            state.lastSpeechEnd = performance.now();
          },
        });
        if (stopped) return void vad.destroy();
        state.destroy = () => void vad.destroy().catch(() => undefined);
        neural = state;
      } catch {
        neuralFailed = true;
      }
    })();
  }

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    if (recorder.state !== "inactive") recorder.stop();
  };

  const tick = () => {
    const now = performance.now();
    const byLoudness = loud.push(rms(), now);
    if (!roomTold && loud.noisy !== undefined) {
      roomTold = true;
      opts.onRoom?.(loud.noisy);
    }
    const n = neural as typeof neural;
    if (n) {
      // The neural judge decides; loudness only draws the level.
      if (end === "auto") {
        if (n.heard && !n.speaking && n.lastSpeechEnd > 0) return stop();
        if (!n.heard && !n.speaking && now - started > giveUpMs) return stop();
      }
      if (now - started > maxMs) return stop();
    } else if (neuralFailed || now - started > NEURAL_START_MS) {
      if (loud.heard) told();
      if (end === "auto" && byLoudness === "stop") return stop();
      if (now - started > maxMs) return stop();
    }
    raf = requestAnimationFrame(tick);
  };

  const done = new Promise<Utterance>((resolve, reject) => {
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      opts.onLevel?.(0);
      const n = neural as typeof neural;
      n?.destroy();
      const judge = n ? "silero" : "loudness";
      // Which detector judged the last turn: for anyone checking the mic before a demo (and the browser tests).
      document.documentElement.dataset.listenJudge = judge;
      // A turn the neural judge listened to counts only if it heard a person; else loudness.
      const heard = n ? n.heard : loud.heard;
      try {
        const blob = new Blob(chunks, { type: recorder.mimeType });
        const wav = heard ? await toWav16k(blob, ctx) : undefined;
        resolve({ wav, heardSpeech: heard, durationMs: performance.now() - started, judge });
      } catch (err) {
        reject(err);
      } finally {
        ctx.close().catch(() => undefined);
      }
    };
  });
  recorder.start(250);
  raf = requestAnimationFrame(tick);
  return { stop, done };
}

/** Start fetching the neural detector (after the first tap), so the next turn has it. */
export function prepareListening(): void {
  void loadSilero();
}

/** On a page with a mic: have the neural detector ready before the first tap. */
export { warmSilero } from "@/components/app/silero";

/**
 * A short rising tone: the mic is open again. Quiet, under a quarter of a
 * second, and finished before the mic opens, so it is never heard as speech.
 */
export function startTone(): Promise<void> {
  return new Promise((resolve) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(780, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.17);
      osc.onended = () => {
        ctx.close().catch(() => undefined);
        resolve();
      };
      window.setTimeout(resolve, 400);
    } catch {
      resolve();
    }
  });
}

async function toWav16k(blob: Blob, ctx: AudioContext): Promise<Blob> {
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  const rate = 16000;
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const samples = (await offline.startRendering()).getChannelData(0);
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  str(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (const s of samples) {
    const v = Math.max(-1, Math.min(1, s));
    view.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    o += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

// ---------------------------------------------------------------------------
// Browser speech recognition (free floor)

type SR = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string; confidence?: number }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

export function browserSpeechSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export class MicDeniedError extends Error {}

export function browserRecognize(lang: string, opts: { onPartial?: (text: string) => void; onLevel?: Level } = {}): ListenHandle {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  const rec = new (w.SpeechRecognition || w.webkitSpeechRecognition)!();
  rec.lang = lang;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  rec.continuous = false;
  const started = performance.now();
  let finalText = "";
  let interim = "";
  let denied = false;
  let confidence: number | undefined;
  let level: { stream: MediaStream; ctx: AudioContext; raf: number } | null = null;

  // A level meter alongside recognition, so the mic visibly reacts.
  if (opts.onLevel && micSupported()) {
    openMic()
      .then((stream) => {
        const m = meter(stream, opts.onLevel);
        const loop = () => {
          m.rms();
          if (level) level.raf = requestAnimationFrame(loop);
        };
        level = { stream, ctx: m.ctx, raf: requestAnimationFrame(loop) };
      })
      .catch(() => undefined);
  }
  const cleanup = () => {
    if (level) {
      cancelAnimationFrame(level.raf);
      level.stream.getTracks().forEach((t) => t.stop());
      level.ctx.close().catch(() => undefined);
      level = null;
    }
    opts.onLevel?.(0);
  };

  const done = new Promise<Utterance>((resolve, reject) => {
    rec.onresult = (e) => {
      interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          finalText += `${r[0]?.transcript ?? ""} `;
          // Some browsers say 0 when they don't know: only a real score counts.
          const c = r[0]?.confidence;
          if (typeof c === "number" && c > 0) confidence = confidence === undefined ? c : Math.min(confidence, c);
        }
        else interim += r[0]?.transcript ?? "";
      }
      opts.onPartial?.(`${finalText}${interim}`.trim());
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") denied = true;
    };
    rec.onend = () => {
      cleanup();
      if (denied) return reject(new MicDeniedError("mic denied"));
      const text = `${finalText}${interim}`.trim();
      resolve({ text, heardSpeech: Boolean(text), durationMs: performance.now() - started, ...(confidence !== undefined ? { confidence } : {}) });
    };
  });
  rec.start();
  return { stop: () => rec.stop(), done };
}

// ---------------------------------------------------------------------------
// Speaking

/**
 * How a reply's speech ended. "blocked": the browser refused to play without a
 * tap (iOS Safari, mostly), so the person has to be offered a button.
 */
export type Spoken = "done" | "blocked" | "stopped";

/** 10 ms of silence: played inside a tap, it lets the phone play replies later. */
const SILENCE =
  "data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";

/**
 * One audio element for every reply. iOS only lets an element play by itself
 * once it has played inside a tap, so it is unlocked there and then reused.
 */
let shared: HTMLAudioElement | null = null;
let unlocked = false;
let voiceUnlocked = false;
let current: HTMLAudioElement | null = null;
/** Goes up whenever speech starts or is stopped, so a later part knows it is no longer wanted. */
let speaking = 0;
/** Ends the wait of whatever is speaking now, so a stopped reply never leaves "Speaking…" on screen. */
let settle: (() => void) | null = null;

function player(): HTMLAudioElement {
  if (!shared) {
    shared = new Audio();
    shared.preload = "auto";
  }
  return shared;
}

/**
 * Call inside a tap (the mic, Listen, a button that asks something): a moment
 * of silence then, so replies that arrive later can be played on iPhones.
 */
export function unlockAudio(): void {
  if (typeof window === "undefined") return;
  const audio = player();
  if (!unlocked && audio.paused) {
    audio.src = SILENCE;
    audio
      .play()
      .then(() => (unlocked = true))
      .catch(() => undefined);
  }
  // The browser's own voice has the same rule on iOS.
  if (!voiceUnlocked && "speechSynthesis" in window) {
    voiceUnlocked = true;
    const hush = new SpeechSynthesisUtterance(" ");
    hush.volume = 0;
    // Refused (not inside a tap after all): try again at the next one.
    hush.onerror = (e) => {
      if (e.error === "not-allowed") voiceUnlocked = false;
    };
    window.speechSynthesis.speak(hush);
  }
}

export function stopSpeaking(): void {
  speaking += 1;
  if (current) {
    current.pause();
    current = null;
  }
  settle?.();
  settle = null;
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}

export function browserVoiceFor(bcp47: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const short = bcp47.slice(0, 2).toLowerCase();
  return window.speechSynthesis.getVoices().some((v) => v.lang.replace("_", "-").toLowerCase().startsWith(short));
}

export type Speakable = {
  /** Server audio for the reply, or for its first part when `rest` is set. */
  url?: string;
  text: string;
  bcp47: string;
  rest?: { text: string; url: Promise<string | null> };
  /**
   * With no `url`: ask the server for a human voice in this language first
   * (the browser's voice only if there is none). Leave it out when the server
   * was already asked for this text.
   */
  lang?: Lang;
};

/** A human-voice clip for words the app says by itself, or null (then the browser speaks). */
async function clipFor(text: string, lang: Lang): Promise<string | null> {
  const res = await fetch("/api/v1/voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 2000), lang }) }).catch(() => null);
  if (!res?.ok) return null;
  const body = (await res.json().catch(() => null)) as { url?: string | null } | null;
  return body?.url ?? null;
}

/**
 * Speak a reply. Resolves when speech ends, when it is stopped (stopSpeaking,
 * or another reply starting), or at once if nothing can speak.
 */
export async function speak(opts: Speakable): Promise<Spoken> {
  stopSpeaking();
  const mine = speaking;
  if (!opts.url && opts.lang) {
    const url = await clipFor(opts.text, opts.lang);
    if (mine !== speaking) return "stopped";
    if (url) opts = { ...opts, url };
  }
  if (!opts.url) return speakWithBrowser(opts.text, opts.bcp47);
  const audio = player();
  current = audio;
  const first = opts.rest && opts.text.endsWith(opts.rest.text) ? opts.text.slice(0, -opts.rest.text.length) : opts.text;
  const head = await play(audio, opts.url);
  if (mine !== speaking) return "stopped";
  // Not allowed to play by itself: the browser's voice would not be either.
  if (head === "blocked") return "blocked";
  if (head === "failed") {
    const said = await speakWithBrowser(first, opts.bcp47);
    if (said !== "done") return said;
  }
  const rest = opts.rest;
  if (!rest) return "done";
  // Waiting for the second part can be stopped too.
  const url = await new Promise<string | null>((resolve) => {
    settle = () => resolve(null);
    rest.url.then(resolve, () => resolve(null));
  });
  if (mine !== speaking) return "stopped";
  // The same element: phones may refuse to start a second one by itself.
  const tail = url ? await play(audio, url) : "failed";
  if (mine !== speaking) return "stopped";
  if (tail === "blocked") return "blocked";
  return tail === "failed" ? speakWithBrowser(rest.text, opts.bcp47) : "done";
}

function play(audio: HTMLAudioElement, url: string): Promise<Spoken | "failed"> {
  return new Promise((resolve) => {
    settle = () => resolve("stopped");
    audio.onended = () => resolve("done");
    audio.onerror = () => resolve("failed");
    audio.src = url;
    audio
      .play()
      .then(() => (unlocked = true))
      .catch((err: Error) => resolve(err.name === "NotAllowedError" ? "blocked" : err.name === "AbortError" ? "stopped" : "failed"));
  });
}

function speakWithBrowser(text: string, bcp47: string): Promise<Spoken> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolve("done");
    const u = new SpeechSynthesisUtterance(text);
    u.lang = bcp47;
    const short = bcp47.slice(0, 2).toLowerCase();
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(short));
    if (voice) u.voice = voice;
    u.rate = 0.95;
    settle = () => resolve("stopped");
    u.onend = () => resolve("done");
    u.onerror = (e) => resolve(e.error === "not-allowed" ? "blocked" : e.error === "interrupted" || e.error === "canceled" ? "stopped" : "done");
    window.speechSynthesis.speak(u);
  });
}

/** Read a turn reply: the first line at once, the address of the rest when it comes. */
export async function readTurn<T>(res: Response): Promise<{ first: T; restUrl: Promise<string | null> }> {
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  const nextLine = async (): Promise<string | null> => {
    for (;;) {
      const at = buffer.indexOf("\n");
      if (at >= 0) {
        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 1);
        return line;
      }
      const { value, done } = await reader.read();
      if (done) return null;
      buffer += value;
    }
  };
  const line = await nextLine();
  if (line === null) throw new Error("empty reply");
  const restUrl = nextLine()
    .then((l) => {
      const url = l ? ((JSON.parse(l) as { restUrl: string | null }).restUrl ?? null) : null;
      if (url && !url.startsWith("data:")) void fetch(url).catch(() => {}); // warm the cache, so there is no gap
      return url;
    })
    .catch(() => null);
  return { first: JSON.parse(line) as T, restUrl };
}
