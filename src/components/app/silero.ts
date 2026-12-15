"use client";

// The neural speech detector (Silero VAD, run in the browser by onnxruntime).
// It tells a voice from a crowd: a hall's chatter, a fan, a door are not a
// person speaking to the phone, however loud they are.
//
// Loaded as two plain scripts from /vad (copied there at build time, see
// scripts/copy-vad-assets.mjs), so it never goes through the app's bundle and
// costs nothing until the mic is first used. If it can't load (old browser,
// no network, files missing), listening falls back to the loudness detector.

import type { MicVAD, RealTimeVADOptions } from "@ricky0123/vad-web";

type VadGlobal = { MicVAD: { new: (options?: Partial<RealTimeVADOptions>) => Promise<MicVAD> } };
type OrtGlobal = { env: { wasm: { numThreads?: number; wasmPaths?: string } } };

export const VAD_BASE = "/vad/";

let loading: Promise<VadGlobal | null> | null = null;

function script(src: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    const timer = window.setTimeout(() => reject(new Error(`timeout ${src}`)), timeoutMs);
    el.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    el.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error(`failed ${src}`));
    };
    document.head.appendChild(el);
  });
}

/** Load the detector once per page. Null when it can't run here. */
export function loadSilero(): Promise<VadGlobal | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (loading) return loading;
  const w = window as unknown as { vad?: VadGlobal; ort?: OrtGlobal; AudioWorkletNode?: unknown; WebAssembly?: unknown };
  if (!w.WebAssembly || !w.AudioWorkletNode) return (loading = Promise.resolve(null));
  loading = (async () => {
    try {
      if (!w.ort) await script(`${VAD_BASE}ort.wasm.min.js`, 20_000);
      if (!w.ort) return null;
      // One thread: no cross-origin isolation needed, and plenty for a 32 ms frame.
      w.ort.env.wasm.numThreads = 1;
      w.ort.env.wasm.wasmPaths = VAD_BASE;
      if (!w.vad) await script(`${VAD_BASE}vad.bundle.min.js`, 20_000);
      return w.vad ?? null;
    } catch {
      return null;
    }
  })();
  return loading;
}

/**
 * Get the detector ready before the first tap: its scripts, and the model and
 * runtime files a turn fetches when it starts. Runs when the page is idle, so
 * a visitor's first turn in a noisy room is judged by the model, not loudness.
 */
let warmed = false;
export function warmSilero(): void {
  if (warmed || typeof window === "undefined") return;
  warmed = true;
  const go = () =>
    void loadSilero().then((lib) => {
      if (!lib) return;
      for (const f of ["silero_vad_v5.onnx", "ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs", "vad.worklet.bundle.min.js"]) void fetch(`${VAD_BASE}${f}`).catch(() => undefined);
    });
  const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void };
  if (w.requestIdleCallback) w.requestIdleCallback(go, { timeout: 3000 });
  else setTimeout(go, 1000);
}

/** Whether the detector has loaded already (no waiting). */
export function sileroReady(): boolean {
  return typeof window !== "undefined" && Boolean((window as unknown as { vad?: unknown }).vad);
}

/** The options a turn starts with: a person, not the room. */
export function sileroOptions(stream: MediaStream, audioContext: AudioContext): Partial<RealTimeVADOptions> {
  return {
    model: "v5",
    baseAssetPath: VAD_BASE,
    onnxWASMBasePath: VAD_BASE,
    audioContext,
    getStream: async () => stream,
    pauseStream: async () => undefined,
    resumeStream: async (s) => s,
    startOnLoad: true,
    // Speech is what the model is sure of; it stays speech through short pauses.
    positiveSpeechThreshold: 0.5,
    negativeSpeechThreshold: 0.35,
    // Under a quarter of a second is a misfire (a cough, a laugh nearby): nothing is sent.
    minSpeechMs: 250,
    // The quiet after speech that ends the turn.
    redemptionMs: 1200,
    preSpeechPadMs: 300,
    submitUserSpeechOnPause: false,
  };
}
