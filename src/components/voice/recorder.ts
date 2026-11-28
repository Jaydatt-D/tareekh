"use client";

// Microphone capture for the web app.
// - Asks the browser for echo cancellation, noise suppression and automatic
//   gain, which helps a lot in markets and on buses.
// - Stops by itself after the speaker goes quiet (simple voice activity
//   detection against the measured background noise), so nobody has to find
//   a stop button.
// - Converts the recording to 16 kHz mono 16-bit WAV on the device, which is
//   what the Wispr Flow API expects.

export type Recording = { wav: Blob; durationMs: number; heardSpeech: boolean };

export type RecorderHandle = { stop: () => void; promise: Promise<Recording> };

export async function startRecording(opts: { onLevel?: (level: number) => void; maxMs?: number } = {}): Promise<RecorderHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);

  const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m));
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const started = performance.now();
  const maxMs = opts.maxMs ?? 15000;
  let noiseFloor = 0;
  let calibrated = 0;
  let heardSpeech = false;
  let lastVoice = started;
  let raf = 0;
  const buf = new Float32Array(analyser.fftSize);

  const tick = () => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    const rms = Math.sqrt(sum / buf.length);
    const now = performance.now();
    if (now - started < 400) {
      noiseFloor = (noiseFloor * calibrated + rms) / (calibrated + 1);
      calibrated++;
    } else {
      const threshold = Math.max(0.015, noiseFloor * 2.5);
      if (rms > threshold) {
        heardSpeech = true;
        lastVoice = now;
      }
      const silentFor = now - lastVoice;
      if ((heardSpeech && silentFor > 1400) || (!heardSpeech && now - started > 6000) || now - started > maxMs) {
        stop();
        return;
      }
    }
    opts.onLevel?.(Math.min(1, rms * 12));
    raf = requestAnimationFrame(tick);
  };

  let stopped = false;
  const promise = new Promise<Recording>((resolve, reject) => {
    recorder.onstop = async () => {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
      try {
        const blob = new Blob(chunks, { type: recorder.mimeType });
        const wav = await toWav16k(blob, ctx);
        resolve({ wav, durationMs: performance.now() - started, heardSpeech });
      } catch (err) {
        reject(err);
      } finally {
        ctx.close().catch(() => undefined);
      }
    };
  });

  function stop() {
    if (stopped) return;
    stopped = true;
    if (recorder.state !== "inactive") recorder.stop();
  }

  recorder.start(250);
  raf = requestAnimationFrame(tick);
  return { stop, promise };
}

async function toWav16k(blob: Blob, ctx: AudioContext): Promise<Blob> {
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  const rate = 16000;
  const length = Math.max(1, Math.ceil(decoded.duration * rate));
  const offline = new OfflineAudioContext(1, length, rate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const rendered = await offline.startRendering();
  return encodeWav(rendered.getChannelData(0), rate);
}

function encodeWav(samples: Float32Array, rate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => [...s].forEach((c, i) => view.setUint8(off + i, c.charCodeAt(0)));
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let off = 44;
  for (const s of samples) {
    const v = Math.max(-1, Math.min(1, s));
    view.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    off += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

// The browser's own speech recognition, used when no speech key is set.
type SR = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function browserSpeechSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startBrowserSpeech(lang: string): RecorderHandle & { promise: Promise<Recording & { text: string }> } {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  const Ctor = (w.SpeechRecognition || w.webkitSpeechRecognition)!;
  const rec = new Ctor();
  rec.lang = lang;
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.continuous = false;
  const started = performance.now();
  let text = "";
  const promise = new Promise<Recording & { text: string }>((resolve) => {
    rec.onresult = (e) => {
      text = Array.from(e.results)
        .map((r) => r[0]?.transcript ?? "")
        .join(" ")
        .trim();
    };
    rec.onerror = () => undefined;
    rec.onend = () => resolve({ text, wav: new Blob(), durationMs: performance.now() - started, heardSpeech: Boolean(text) });
  });
  rec.start();
  return { stop: () => rec.stop(), promise };
}
