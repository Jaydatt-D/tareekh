// Audio conversion. Browser recordings arrive as WebM/Opus, WhatsApp voice
// notes as OGG/Opus and call recordings as 8 kHz WAV; Wispr Flow wants 16 kHz
// mono 16-bit WAV. ffmpeg is installed in the Docker image. Without it, the
// providers that accept the original audio (ElevenLabs Scribe, Sarvam) are used.

import { spawn, spawnSync } from "node:child_process";
import { log } from "@/platform/logger";

let checked: boolean | null = null;

export function hasFfmpeg(): boolean {
  if (checked === null) {
    try {
      checked = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
    } catch {
      checked = false;
    }
    if (!checked) log.info("ffmpeg not found; audio conversion disabled", { component: "audio" });
  }
  return checked;
}

export function toWav16k(input: Buffer): Promise<Buffer | null> {
  if (!hasFfmpeg()) return Promise.resolve(null);
  return new Promise((resolve) => {
    const proc = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-ac", "1", "-ar", "16000", "-sample_fmt", "s16", "-f", "wav", "pipe:1"]);
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => proc.kill("SIGKILL"), 10_000);
    proc.stdout.on("data", (c: Buffer) => chunks.push(c));
    proc.on("error", () => {
      clearTimeout(timer);
      resolve(null);
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      resolve(code === 0 && chunks.length ? Buffer.concat(chunks) : null);
    });
    proc.stdin.on("error", () => undefined);
    proc.stdin.end(input);
  });
}

/** More than ~0.3 s of audio in a 16 kHz mono WAV. */
export function wavHasAudio(wav: Buffer): boolean {
  return wav.length > 44 + 16000 * 2 * 0.3;
}
