// When the mic opens by itself, and when it doesn't. Kept apart from the
// screen so it can be tested: the rules that stop a noisy room from keeping
// the mic open in a loop (noise heard as speech, answered with "say that
// again", which reopens the mic, which hears the noise again).
//
//   idle ──tap or hold──▶ listening ──speech ends──▶ thinking ──▶ speaking
//   speaking ──done, needs an answer, real speech last turn──▶ wait 700 ms ──▶ listening
//   speaking ──done, anything else──▶ idle
//   listening ──no speech or a misfire──▶ idle   (two in a row: "Tap to talk")
//   speaking ──you talk, headset on──▶ listening
//   anything ──Stop──▶ idle

/** "hold": hold the button while speaking (a noisy room). "hands_free": a conversation. */
export type MicMode = "hold" | "hands_free";

/** After a reply ends, before the mic opens again. */
export const RELISTEN_DELAY_MS = 700;
/** Automatic turns in a row with no real speech before the mic stops reopening. */
export const MAX_AUTO_MISSES = 2;
/** Hands-free ends after this long with no real speech. */
export const HANDS_FREE_IDLE_MS = 120_000;

export type TurnTakingState = {
  mode: MicMode;
  /** Automatic turns in a row that heard no real speech. */
  autoMisses: number;
  /** When a person last really spoke (ms). */
  lastSpeechAt: number;
  /** Whether the last turn was real speech that got a real (not silent) reply. */
  lastTurnReal: boolean;
};

export function initialTurnTaking(mode: MicMode, now: number): TurnTakingState {
  return { mode, autoMisses: 0, lastSpeechAt: now, lastTurnReal: false };
}

/** What a listen came to. */
export type ListenOutcome =
  /** Nothing a person said: no speech, a misfire, or the server found only noise in it. */
  | "no_speech"
  /** A person spoke, and the reply was real. */
  | "spoke";

export function afterListen(s: TurnTakingState, outcome: ListenOutcome, auto: boolean, now: number): TurnTakingState {
  if (outcome === "spoke") return { ...s, autoMisses: 0, lastSpeechAt: now, lastTurnReal: true };
  return { ...s, autoMisses: auto ? s.autoMisses + 1 : s.autoMisses, lastTurnReal: false };
}

/** A tap or a typed message is the person being there: the count starts again. */
export function afterTap(s: TurnTakingState, now: number): TurnTakingState {
  return { ...s, autoMisses: 0, lastSpeechAt: now };
}

export type ReplyEnd = {
  /** How speaking the reply ended. Only a reply heard to the end may reopen the mic. */
  spoken: "done" | "blocked" | "stopped";
  /** The reply asks something. */
  expectsReply: boolean;
  /**
   * The reply is one that must not reopen the mic even though it asks
   * something ("say that again", "no case found", an offer of help): it is
   * spoken, and the next turn starts with a tap.
   */
  noRelisten?: boolean;
};

/** After a reply: open the mic again (after RELISTEN_DELAY_MS), or stay idle. */
export function shouldRelisten(s: TurnTakingState, reply: ReplyEnd, now: number): boolean {
  if (s.mode !== "hands_free") return false;
  if (reply.spoken !== "done" || !reply.expectsReply || reply.noRelisten) return false;
  if (!s.lastTurnReal) return false;
  if (s.autoMisses >= MAX_AUTO_MISSES) return false;
  if (now - s.lastSpeechAt > HANDS_FREE_IDLE_MS) return false;
  return true;
}

/** Show "Tap to talk": the mic stopped reopening by itself. */
export function tapToTalk(s: TurnTakingState, now: number): boolean {
  return s.autoMisses >= MAX_AUTO_MISSES || (s.mode === "hands_free" && now - s.lastSpeechAt > HANDS_FREE_IDLE_MS);
}

/** The reply kinds that are spoken but never reopen the mic by themselves. */
export const NO_RELISTEN_KINDS: ReadonlySet<string> = new Set(["retry", "not_found", "assist_offer", "blurry", "photo_unavailable"]);

/** Whether a phone's audio is going to a headset, by the names the browser gives its devices. */
export function looksLikeHeadset(labels: string[]): boolean {
  return labels.some((l) => /head(set|phone)|earphone|earbud|airpods|buds|bluetooth|hands-?free|wired|usb audio|jabra|bose|sony wh|wf-/i.test(l));
}
