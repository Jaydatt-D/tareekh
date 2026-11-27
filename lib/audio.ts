// Audio conversion for phone channels. WhatsApp voice notes arrive as
// OGG/Opus and Twilio call recordings as 8 kHz WAV; Wispr Flow wants 16 kHz
// mono 16-bit WAV. ffmpeg is installed in the Docker image. If it is missing,
// the caller skips Wispr and sends the original audio to ElevenLabs Scribe.

import { spawn, spawnSync } from "node:child_process";

let ffmpegChecked: boolean | null = null;

export function hasFfmpeg(): boolean {
  if (ffmpegChecked === null) {
    try {
      ffmpegChecked = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
    } catch {
      ffmpegChecked = false;
    }
  }
  return ffmpegChecked;
}

export function toWav16k(input: Buffer): Promise<Buffer | null> {
  if (!hasFfmpeg()) return Promise.resolve(null);
  return new Promise((resolve) => {
    const proc = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-ac", "1", "-ar", "16000", "-sample_fmt", "s16", "-f", "wav", "pipe:1"]);
    const chunks: Buffer[] = [];
    proc.stdout.on("data", (c: Buffer) => chunks.push(c));
    proc.on("error", () => resolve(null));
    proc.on("close", (code) => resolve(code === 0 && chunks.length ? Buffer.concat(chunks) : null));
    proc.stdin.on("error", () => undefined);
    proc.stdin.end(input);
  });
}

/** Rough check that a WAV buffer holds more than ~0.3 s of audio. */
export function wavHasAudio(wav: Buffer): boolean {
  return wav.length > 44 + 16000 * 2 * 0.3;
}
