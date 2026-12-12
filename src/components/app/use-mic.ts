"use client";

// The mic, as one piece any screen can use: hold-to-talk or hands-free, a
// Stop that ends everything, and the rules for when the mic opens again by
// itself (turn-taking.ts). The screen says what to do with what was heard
// (onUtterance) and tells the mic how each reply went (listened, replyEnded).
//
//   const mic = useMic({ canListen, lang, onUtterance });
//   <button onPointerDown={mic.press} onPointerUp={mic.release} …>
//   mic.listened("spoke" | "no_speech", auto)   once the server answered
//   mic.speaking()                               when a reply starts playing
//   mic.replyEnded({ spoken, expectsReply, noRelisten })   when it stops

import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { browserRecognize, MicDeniedError, prepareListening, recordUtterance, warmSilero, startTone, stopSpeaking, unlockAudio, type ListenHandle, type Utterance } from "@/components/app/voice-io";
import {
  afterListen,
  afterTap,
  initialTurnTaking,
  looksLikeHeadset,
  RELISTEN_DELAY_MS,
  shouldRelisten,
  tapToTalk,
  type ListenOutcome,
  type MicMode,
  type ReplyEnd,
  type TurnTakingState,
} from "@/components/app/turn-taking";

export type CanListen = "server" | "browser" | "none";
export type MicHint = "noisy" | "tap_to_talk" | null;
export type HeardInfo = {
  /** The mic opened by itself (after a question), or listened over Tareekh's voice. */
  auto: boolean;
};

const MODE_KEY = "tareekh.micMode";
const HEADSET_KEY = "tareekh.headset";
/** Released sooner than this after pressing: a tap, not a hold. The mic stays open until the next tap. */
const TAP_MS = 300;

export type MicApi = {
  listening: boolean;
  level: number;
  /** Words heard so far (the browser's own recognition only). */
  partial: string;
  mode: MicMode;
  setMode: (m: MicMode) => void;
  headset: boolean;
  setHeadset: (on: boolean) => void;
  hint: MicHint;
  /** The pointer went down on the mic (or Space was pressed). */
  press: () => void;
  /** The pointer came up (or Space was let go). */
  release: () => void;
  /** A keyboard activation of the mic button: open it, or end the turn. */
  toggle: () => void;
  /** Open the mic now. */
  start: (opts?: { auto?: boolean; end?: "auto" | "hold" }) => void;
  /** End this turn: what was said is sent. */
  finish: () => void;
  /** Stop everything (Stop button): the mic, a planned re-listen, Tareekh's voice. Nothing is sent. */
  stop: () => void;
  /** What the last listen came to, once the server answered it. */
  listened: (outcome: ListenOutcome, auto: boolean) => void;
  /** The person typed or tapped instead of speaking. */
  noteTap: () => void;
  /** A reply started playing: with a headset in hands-free, listen for someone talking over it. */
  speaking: () => void;
  /** A reply finished (or was cut short): open the mic again, or not. */
  replyEnded: (r: ReplyEnd) => void;
};

export function useMic({
  canListen,
  lang,
  onUtterance,
  onNothing,
  onError,
}: {
  canListen: CanListen;
  lang: Lang;
  /** Someone spoke: send it. */
  onUtterance: (u: Utterance, info: HeardInfo) => void | Promise<void>;
  /** The mic closed with no one speaking. */
  onNothing?: (info: HeardInfo) => void;
  /** The mic couldn't open: refused, or there is none. */
  onError?: (kind: "denied" | "none") => void;
}): MicApi {
  const [listening, setListening] = useState(false);
  const [level, setLevel] = useState(0);
  const [partial, setPartial] = useState("");
  const [mode, setModeState] = useState<MicMode>("hands_free");
  const [headset, setHeadsetState] = useState(false);
  const [hint, setHint] = useState<MicHint>(null);

  const tt = useRef<TurnTakingState>(initialTurnTaking("hands_free", 0));
  // The person chose the mode themselves: a loud room doesn't change it.
  const chosen = useRef(false);
  const handle = useRef<ListenHandle | null>(null);
  const relisten = useRef<number | undefined>(undefined);
  // Each listen gets a number; an older one finishing late is ignored.
  const seq = useRef(0);
  const pressedAt = useRef(0);
  const latched = useRef(false);
  // A listen opened under Tareekh's voice (headset, hands-free), and whether the person spoke over it.
  const watcher = useRef<{ seq: number; spoke: boolean } | null>(null);
  const alive = useRef(true);
  const cb = useRef({ onUtterance, onNothing, onError, canListen, lang });
  useEffect(() => {
    cb.current = { onUtterance, onNothing, onError, canListen, lang };
  });

  // The neural detector, ready before the first tap.
  useEffect(() => {
    if (canListen === "server") warmSilero();
  }, [canListen]);

  // Saved choices, and a guess at a headset from the device names.
  useEffect(() => {
    alive.current = true;
    const saved = localStorage.getItem(MODE_KEY);
    const now = performance.now();
    if (saved === "hold" || saved === "hands_free") {
      chosen.current = true;
      tt.current = initialTurnTaking(saved, now);
      // Saved choices are read after hydration on purpose.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setModeState(saved);
    } else tt.current = initialTurnTaking("hands_free", now);
    const savedHeadset = localStorage.getItem(HEADSET_KEY);
    if (savedHeadset !== null) setHeadsetState(savedHeadset === "1");
    else
      navigator.mediaDevices
        ?.enumerateDevices?.()
        .then((ds) => alive.current && looksLikeHeadset(ds.filter((d) => d.kind === "audiooutput" || d.kind === "audioinput").map((d) => d.label)) && setHeadsetState(true))
        .catch(() => undefined);
    return () => {
      alive.current = false;
      window.clearTimeout(relisten.current);
      seq.current += 1;
      handle.current?.stop();
    };
  }, []);

  const setMode = useCallback((m: MicMode) => {
    chosen.current = true;
    tt.current = { ...afterTap(tt.current, performance.now()), mode: m };
    localStorage.setItem(MODE_KEY, m);
    setModeState(m);
    setHint(null);
  }, []);

  const setHeadset = useCallback((on: boolean) => {
    localStorage.setItem(HEADSET_KEY, on ? "1" : "0");
    setHeadsetState(on);
  }, []);

  const closeCurrent = useCallback(() => {
    seq.current += 1;
    watcher.current = null;
    latched.current = false;
    const h = handle.current;
    handle.current = null;
    h?.stop();
    setListening(false);
    setPartial("");
    setLevel(0);
  }, []);

  const start = useCallback(
    async (opts: { auto?: boolean; end?: "auto" | "hold"; underVoice?: boolean } = {}) => {
      const auto = Boolean(opts.auto);
      window.clearTimeout(relisten.current);
      if (handle.current) closeCurrent();
      const { canListen: can, lang: speakLang } = cb.current;
      if (can === "none") return cb.current.onError?.("none");
      if (!opts.underVoice) stopSpeaking();
      if (!auto) tt.current = afterTap(tt.current, performance.now());
      setHint(null);
      const mine = ++seq.current;
      const end = opts.end ?? (tt.current.mode === "hold" ? "hold" : "auto");
      try {
        if (auto && !opts.underVoice) await startTone();
        if (mine !== seq.current || !alive.current) return;
        setListening(true);
        let h: ListenHandle;
        if (can === "server") {
          h = await recordUtterance({
            onLevel: setLevel,
            end,
            // Under Tareekh's voice: wait as long as the reply lasts.
            giveUpMs: opts.underVoice ? 120_000 : undefined,
            onRoom: (noisy) => {
              if (noisy && !chosen.current && tt.current.mode !== "hold") {
                tt.current = { ...tt.current, mode: "hold" };
                setModeState("hold");
                setHint("noisy");
              }
            },
            onSpeech: () => {
              const w = watcher.current;
              if (w && w.seq === mine) {
                w.spoke = true;
                // Talking over Tareekh: it stops, and listens.
                stopSpeaking();
              }
            },
          });
        } else {
          setPartial("");
          h = browserRecognize(LANGS[speakLang].bcp47, { onPartial: setPartial, onLevel: setLevel });
        }
        if (mine !== seq.current || !alive.current) return h.stop();
        handle.current = h;
        if (opts.underVoice) watcher.current = { seq: mine, spoke: false };
        const u = await h.done;
        if (mine !== seq.current) return;
        handle.current = null;
        watcher.current = null;
        setListening(false);
        setPartial("");
        if (!alive.current) return;
        const info = { auto: auto || Boolean(opts.underVoice) };
        if (!u.heardSpeech || (!u.wav && !u.text)) {
          tt.current = afterListen(tt.current, "no_speech", info.auto, performance.now());
          if (tapToTalk(tt.current, performance.now())) setHint("tap_to_talk");
          cb.current.onNothing?.(info);
          return;
        }
        await cb.current.onUtterance(u, info);
      } catch (err) {
        if (mine !== seq.current || !alive.current) return;
        handle.current = null;
        setListening(false);
        setLevel(0);
        cb.current.onError?.(err instanceof MicDeniedError || (err as Error)?.name === "NotAllowedError" ? "denied" : "none");
      }
    },
    [closeCurrent],
  );

  const finish = useCallback(() => {
    latched.current = false;
    handle.current?.stop();
  }, []);

  const stop = useCallback(() => {
    window.clearTimeout(relisten.current);
    closeCurrent();
    stopSpeaking();
  }, [closeCurrent]);

  const press = useCallback(() => {
    unlockAudio();
    prepareListening();
    if (handle.current && !watcher.current) {
      // Open already (latched by a tap, or hands-free): this press ends the turn.
      latched.current = false;
      finish();
      return;
    }
    pressedAt.current = performance.now();
    latched.current = false;
    void start({ end: tt.current.mode === "hold" ? "hold" : "auto" });
  }, [finish, start]);

  const release = useCallback(() => {
    if (tt.current.mode !== "hold" || !handle.current || latched.current) return;
    // A quick tap in hold mode keeps the mic open until the next tap.
    if (performance.now() - pressedAt.current < TAP_MS) {
      latched.current = true;
      return;
    }
    finish();
  }, [finish]);

  const toggle = useCallback(() => {
    unlockAudio();
    prepareListening();
    if (handle.current && !watcher.current) return finish();
    // From the keyboard, hold mode can't be held: it stays open until the next press.
    latched.current = tt.current.mode === "hold";
    void start({ end: tt.current.mode === "hold" ? "hold" : "auto" });
  }, [finish, start]);

  const listened = useCallback((outcome: ListenOutcome, auto: boolean) => {
    tt.current = afterListen(tt.current, outcome, auto, performance.now());
    if (outcome === "spoke") setHint((h) => (h === "tap_to_talk" ? null : h));
    else if (tapToTalk(tt.current, performance.now())) setHint("tap_to_talk");
  }, []);

  const noteTap = useCallback(() => {
    tt.current = { ...afterTap(tt.current, performance.now()), lastTurnReal: false };
    setHint((h) => (h === "tap_to_talk" ? null : h));
  }, []);

  const speaking = useCallback(() => {
    const s = tt.current;
    // Only with a headset: on a phone speaker the mic would hear Tareekh itself.
    if (s.mode !== "hands_free" || !headset || cb.current.canListen !== "server" || !s.lastTurnReal || handle.current) return;
    void start({ auto: true, end: "auto", underVoice: true });
  }, [headset, start]);

  const replyEnded = useCallback(
    (r: ReplyEnd) => {
      const w = watcher.current;
      // Someone is talking over the reply: that listen goes on.
      if (w?.spoke) return;
      // The reply ended with no one talking over it: the watching listen is not a turn.
      if (w) closeCurrent();
      const now = performance.now();
      if (shouldRelisten(tt.current, r, now)) {
        window.clearTimeout(relisten.current);
        relisten.current = window.setTimeout(() => {
          if (alive.current) void start({ auto: true });
        }, RELISTEN_DELAY_MS);
      } else if (r.spoken === "done" && r.expectsReply && tapToTalk(tt.current, now)) {
        setHint("tap_to_talk");
      }
    },
    [closeCurrent, start],
  );

  return {
    listening,
    level,
    partial,
    mode,
    setMode,
    headset,
    setHeadset,
    hint,
    press,
    release,
    toggle,
    start: (opts) => void start(opts),
    finish,
    stop,
    listened,
    noteTap,
    speaking,
    replyEnded,
  };
}
