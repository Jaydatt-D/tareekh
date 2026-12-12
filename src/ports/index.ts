// Ports: what the application needs from the outside world, independent of
// any vendor. Adapters in src/adapters implement these; the registry walks
// them in order (the Resilience Ladder).

import type { CaseRecord, Lang, Understanding } from "@/core/domain/types";

export type AudioInput = {
  /** Original bytes as recorded (webm/ogg/mp3/wav). */
  data: Buffer;
  mimeType: string;
  /** 16 kHz mono PCM WAV, when ffmpeg could produce it. */
  wav16k?: Buffer;
};

/** confidence: the recognizer's own score (0–1), when it gives one; a low one means it was guessing. */
export type SttResult = { text: string; lang?: Lang; confidence?: number };

export interface SttProvider {
  id: string;
  transcribe(audio: AudioInput, opts: { lang?: Lang; keywords: string[]; signal?: AbortSignal }): Promise<SttResult | null>;
}

export type TtsAudio = { data: Buffer; mimeType: "audio/mpeg" | "audio/wav" };

export interface TtsProvider {
  id: string;
  synthesize(text: string, lang: Lang, signal?: AbortSignal): Promise<TtsAudio | null>;
}

export type NoticeReading = {
  legible: boolean;
  /** What the paper is; an "order" carries its text for "explain my order". */
  kind?: "notice" | "summons" | "order" | "cause_list" | "other";
  orderText?: string;
  cnr?: string;
  petitioner?: string;
  respondent?: string;
  court?: string;
  district?: string;
  nextDate?: string;
  lang?: Lang;
  /**
   * Two reads compared: "agreed", "disagreed" (on a CNR, date, amount or
   * what the order says), or "single" when only one came back in time.
   * Absent when the provider reads once.
   */
  check?: "agreed" | "disagreed" | "single";
};

export type ExplainOutput = { sentences: { text: string; factIds: string[] }[] };

export type ConverseInput = {
  text: string;
  stage: string;
  lang: Lang;
  langPinned: boolean;
  history: { who: "person" | "tareekh"; text: string }[];
  /** The open case's facts, as spoken: the only case facts the model may use. */
  facts?: { key: string; spoken: string }[];
  /** Fixed sentences as examples of tone. */
  examples: string[];
};
export type Conversed = Understanding & { reply?: string; guidance: boolean };
export type SpeakInput = {
  lang: Lang;
  langPinned: boolean;
  message: string;
  history: { who: "person" | "tareekh"; text: string }[];
  /** What to say, with the exact facts: the template sentence. */
  draft: string;
  facts?: { key: string; spoken: string }[];
  /** What was wrong with the last try (from the Fact Guard). */
  fix?: string[];
  /**
   * When the turn's model time runs out (epoch ms). Every model and provider
   * asked for these words shares it, so a slow model cannot stretch the turn.
   */
  deadline?: number;
};

export interface LlmProvider {
  id: string;
  understand(transcript: string, ctx: { stage: string; lang?: Lang; knownCase?: string }): Promise<Understanding | null>;
  readNotice(image: { data: Buffer; mediaType: string }): Promise<NoticeReading | null>;
  explain(input: { lang: Lang; facts: { id: string; key: string; spoken: string }[]; question: string }): Promise<ExplainOutput | null>;
  converse(input: ConverseInput): Promise<Conversed | null>;
  speak(input: SpeakInput): Promise<{ text: string } | null>;
  /** A page command the rules didn't catch. Optional: providers without it are skipped. */
  pickAction?(input: CommandPickInput): Promise<CommandPick | null>;
}

/** One spoken command and what the page on screen offers. */
export type CommandPickInput = {
  transcript: string;
  lang: Lang;
  today: string;
  actions: { id: string; label: string; needs?: string[]; targets?: { id: string; name: string }[] }[];
};
/** The model's pick: an action id from the list (or null), and what it applies to. */
export type CommandPick = { action: string | null; target: string | null; date: string | null; stage: string | null; text: string | null };

export interface CourtDataProvider {
  id: string;
  /** null = the source answered and has no such case; throws when the source is unreachable. */
  fetchByCnr(cnr: string): Promise<CaseRecord | null>;
}

export type SendResult = { provider: string; ids: string[] };

export interface MessagingProvider {
  id: string;
  sendWhatsApp(to: string, text: string, audioUrl?: string): Promise<SendResult>;
  call(to: string, opts: { audioUrl?: string; text: string; lang: Lang }): Promise<SendResult>;
}
