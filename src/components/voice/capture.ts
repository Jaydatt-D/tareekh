"use client";

// One utterance for the page mic. The only place the page mic touches the
// microphone: the shared hold-to-talk / hands-free / Stop control replaces
// listenOnce here, and the page mic keeps working unchanged.

import { browserRecognize, browserSpeechSupported, micSupported, recordUtterance } from "@/components/app/voice-io";

export type Heard = { text?: string; wav?: Blob };
export type Capture = { stop: () => void; done: Promise<Heard | null> };
export type CaptureMode = "server" | "browser" | "none";

/** Server recognition when the server has a speech-to-text key, else the browser's own. */
export function captureMode(serverStt: boolean): CaptureMode {
  return serverStt && micSupported() ? "server" : browserSpeechSupported() ? "browser" : "none";
}

/** Listen once; resolves with what was said, or null when nothing was. */
export async function listenOnce(mode: Exclude<CaptureMode, "none">, bcp47: string, onLevel: (level: number) => void): Promise<Capture> {
  if (mode === "server") {
    const h = await recordUtterance({ onLevel });
    return { stop: h.stop, done: h.done.then((u) => (u.heardSpeech && u.wav ? { wav: u.wav } : null)) };
  }
  const h = browserRecognize(bcp47, { onLevel });
  return { stop: h.stop, done: h.done.then((u) => (u.text ? { text: u.text } : null)) };
}
