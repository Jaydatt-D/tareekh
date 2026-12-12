"use client";

// The litigant app, laid out like a modern assistant: a greeting and a few
// things to try, then one conversation with an input bar at the bottom whose
// mic is the one bold mark on the screen.
//
//   tap mic → speak → Tareekh reads back what it understood → "haan" →
//   the answer is spoken, with the case as a compact card in the
//   conversation; the full case file opens beside it (desktop) or in a
//   drawer (phone) → follow-up questions by voice or by tapping a chip.
//
// Listening uses the server's speech-to-text when a key is set (recorded
// 16 kHz WAV), the browser's own recognition when it is not, and typing or
// sample sentences when neither is available. When a reply asks a question
// and the person was speaking, the mic re-opens by itself in hands-free
// (use-mic.ts and turn-taking.ts decide when, so a noisy room can't keep it
// looping); a noisy room switches to hold-to-talk.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FolderOpen, History, PanelRightOpen, SquarePen, UserPlus, Volume2, WifiOff } from "lucide-react";
import { toast } from "sonner";
import type { TurnResult } from "@/services/turn-service";
import type { OfflinePack } from "@/services/offline-pack";
import { offlineKey } from "@/core/offline-key";
import type { Lang, PhraseLang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ASK } from "@/core/i18n/ask-words";
import { shortDate } from "@/core/speech/format";
import { CaseTopActions } from "@/components/app/case-top-actions";
import { forgetAllCases, type RecentCase } from "@/components/app/recent-cases";
import { newSession } from "@/components/app/session";
import { phrases } from "@/core/i18n/phrases";
import { ui } from "@/core/i18n/ui";
import { CaseFile } from "@/components/app/case-file";
import { CasePreview } from "@/components/app/chat/case-preview";
import { Composer, type Phase } from "@/components/app/chat/composer";
import { Message, type Msg } from "@/components/app/chat/message";
import { Typing } from "@/components/app/chat/typing";
import { Welcome } from "@/components/app/chat/welcome";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { Button } from "@/components/ui/button";
import { LANG_CHOICES, LanguageButton, LanguageSheet } from "@/components/app/language-sheet";
import { onLangChange, setChosenLang, setPageLang } from "@/components/app/app-lang";
import { browserSpeechSupported, micSupported, readTurn, speak, stopSpeaking, unlockAudio, type Spoken, type Utterance } from "@/components/app/voice-io";
import { useMic, type HeardInfo, type MicApi } from "@/components/app/use-mic";
import { MicModeSwitches, micHintText, StopButton } from "@/components/app/mic-controls";
import { NO_RELISTEN_KINDS } from "@/components/app/turn-taking";
import { MIC_WORDS } from "@/core/i18n/mic-words";
import { recentCases, rememberCase } from "@/components/app/recent-cases";
import { chatForCase, listChats, OPEN_CHAT, removeChat, saveChat, titleFor, type SavedChat } from "@/components/app/chats";
import { ChatList } from "@/components/app/chat/chat-list";
import { shrinkPhoto } from "@/components/app/shrink-photo";
import { announceLink, sessionId } from "@/components/app/session";
import { cn } from "@/lib/utils";

/** Where the second part of each reply can be played from, once it is ready. */
const restUrls = new WeakMap<object, Promise<string | null>>();

type HistoryLine = { at: string; channel: string; who: "you" | "tareekh"; text: string };
type Capabilities = { serverStt: boolean; serverTts: boolean; liveCourts?: boolean };
type TurnInput = { text?: string; audio?: Blob; image?: File; action?: string; choice?: string; source?: string; cnr?: string; auto?: boolean; confidence?: number };
/** A case the server accepts as a chat's case: a court CNR, or one the person added (PAPER-…). */
const isCourtCnr = (cnr: string | undefined): cnr is string => Boolean(cnr && /^(?:[A-Z]{4}\d{12}|PAPER-[A-F0-9]{10})$/.test(cnr));
/** Anything that can be spoken: a reply, or the greeting. */
type Sayable = Pick<TurnResult, "speech" | "text" | "lang"> & { meta?: TurnResult["meta"] };

const CHIP_LANGS: PhraseLang[] = LANG_CHOICES;

/** Whether keyboard focus is among the messages (on the button just pressed, say). */
const focusIn = (list: HTMLElement | null) => Boolean(list?.contains(document.activeElement));
/** Whether a reply may take focus: it is still among the messages, or was lost when the pressed button went away. */
const focusFree = (list: HTMLElement | null) => document.activeElement === document.body || focusIn(list);


export function VoiceApp({ demo, capabilities }: { demo: { lang: Lang; text: string }[]; capabilities: Capabilities }) {
  const [lang, setLang] = useState<Lang>("hi");
  const [pinned, setPinned] = useState<Lang | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  // Thinking and speaking; listening is the mic's own (use-mic.ts).
  const [phase, setPhase] = useState<Phase>("idle");
  // Bumped to put the cursor in the text box (no mic, or mic refused).
  const [focusKey, setFocusKey] = useState(0);
  const focusTyping = useCallback(() => setFocusKey((k) => k + 1), []);
  const [caseOpen, setCaseOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [muted, setMuted] = useState(false);
  // Read when a reply is about to be spoken, not when its question was asked.
  const mutedRef = useRef(false);
  // A reply the phone would not play without a tap (iOS): offered as a button.
  const [blocked, setBlocked] = useState<Sayable | null>(null);
  const [online, setOnline] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [canListen, setCanListen] = useState<"server" | "browser" | "none">("none");
  const [langOpen, setLangOpen] = useState(false);
  // Linked to Telegram: the conversation so far (both channels), shown above.
  const [linked, setLinked] = useState(false);
  const [earlier, setEarlier] = useState<HistoryLine[]>([]);
  // A link the bot sent (?link=…): claimed only after the person says yes.
  const [claim, setClaim] = useState<string | null>(null);
  const lastSeen = useRef("");
  // This chat: its id on the device, the case it is about, and whether
  // anything was asked in it yet (the first question starts afresh).
  const chatId = useRef("");
  const chatCnr = useRef<string | undefined>(undefined);
  const chatBegun = useRef(false);
  // A chat just opened from the list is not "updated" by being opened.
  const skipSave = useRef(false);
  const [chatsOpen, setChatsOpen] = useState(false);
  const [chats, setChats] = useState<SavedChat[]>([]);
  // The chat on screen when the list was opened, marked in the list.
  const [listedFrom, setListedFrom] = useState("");
  // A case page's "new question": the case to open once the screen is ready.
  const [askCase, setAskCase] = useState<string | null>(null);
  const [askChat, setAskChat] = useState<string | null>(null);
  const langButtonWrap = useRef<HTMLSpanElement>(null);
  const closeLang = useCallback(() => {
    setLangOpen(false);
    // Focus goes back to the button that opened the sheet.
    langButtonWrap.current?.querySelector("button")?.focus({ preventScroll: true });
  }, []);

  const sid = useRef<string>("");
  const nextId = useRef(1);
  const usedVoice = useRef(false);
  const thread = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // Today's answers for the sample conversations, for when the network fails.
  const pack = useRef<OfflinePack | null>(null);
  // The case the last answer asked "is this your case?" about.
  const confirming = useRef<string | undefined>(undefined);
  const greeted = useRef(false);
  // The mic, for callbacks set up before it (say, send).
  const micRef = useRef<MicApi | null>(null);
  // False once the person leaves this screen: nothing may speak or listen after that.
  const alive = useRef(false);
  // The question on its way, if any (one at a time), and the number of the newest.
  const inFlight = useRef<AbortController | null>(null);
  const turnSeq = useRef(0);
  // The newest thing asked to speak; an older one finishing doesn't touch the status.
  const sayToken = useRef(0);

  const l = ui(lang);
  const a = ASK[lang];
  // The laptop top bar's "new person" question, open or not.
  const [askingFresh, setAskingFresh] = useState(false);
  // The cases saved on this device, for the side panel; read again after each answer.
  const [others, setOthers] = useState<RecentCase[]>([]);
  // Seconds since the mic opened, shown while listening.
  const [secs, setSecs] = useState(0);
  // The phase, for key handlers set up once (set below, once the mic is known).
  const phaseRef = useRef<Phase>("idle");
  const latest = useMemo(() => [...messages].reverse().find((m) => m.turn)?.turn, [messages]);
  const caseTurn = useMemo(() => [...messages].reverse().find((m) => m.turn?.card)?.turn, [messages]);
  // The newest answer is shown large and keeps its buttons; older ones step back.
  const latestTareekhId = useMemo(() => {
    const withTurn = [...messages].reverse().find((m) => m.turn && m.turn === latest);
    return withTurn?.id ?? [...messages].reverse().find((m) => m.who === "tareekh")?.id;
  }, [messages, latest]);

  const push = useCallback((m: Omit<Msg, "id">) => setMessages((prev) => [...prev, { ...m, id: nextId.current++ }]), []);

  /**
   * The greeting, in this language. It replaces the one on screen while
   * nothing has been asked yet, so picking a language re-greets in it.
   * (Fixed phrases are cached on the server: each language is voiced once.)
   */
  const greet = useCallback((to: Lang) => {
    const show = (g: { text: string; lang: Lang; speech?: TurnResult["speech"] }) =>
      setMessages((prev) => {
        if (prev.some((m) => m.who === "you")) return prev;
        return [{ id: nextId.current++, who: "tareekh", text: g.text, lang: g.lang, speech: g.speech ?? { engine: "browser" } }];
      });
    fetch(`/api/v1/greet?lang=${to}`)
      .then((r) => r.json())
      .then(show)
      .catch(() => show({ text: phrases(to).greet, lang: to }));
  }, []);

  /** The shared conversation, for a linked browser. First call fills "earlier"; later ones add what Telegram said since. */
  const loadHistory = useCallback(
    async (first: boolean) => {
      const res = await fetch("/api/v1/history", { headers: { "X-Session-Id": sid.current } }).catch(() => null);
      if (!res?.ok) return;
      const { messages: lines } = (await res.json()) as { messages: HistoryLine[] };
      if (first) setEarlier(lines);
      else for (const m of lines) if (m.at > lastSeen.current && m.channel === "telegram") push({ who: m.who, text: m.text, lang });
      if (lines.length) lastSeen.current = lines[lines.length - 1].at;
    },
    [lang, push],
  );

  const checkLinked = useCallback(async () => {
    const res = await fetch("/api/v1/link", { headers: { "X-Session-Id": sid.current } }).catch(() => null);
    const s = res?.ok ? ((await res.json()) as { linked: boolean }) : { linked: false };
    setLinked(s.linked);
    if (s.linked) await loadHistory(true);
  }, [loadHistory]);

  // First load: session, language preference, capabilities, greeting.
  useEffect(() => {
    sid.current = sessionId();
    chatId.current = crypto.randomUUID();
    // A link from the bot: take it out of the address bar at once (so a
    // reload or a shared screenshot doesn't carry it), and ask before using it.
    const url = new URL(window.location.href);
    const token = url.searchParams.get("link");
    if (token !== null) {
      url.searchParams.delete("link");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      // The address bar is only readable in the browser, after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (/^[A-Za-z0-9_-]{16,64}$/.test(token)) setClaim(token);
    }
    // ?case= (a case page's "new question"): that case's chat. Taken out of the
    // address bar, so a reload starts a new chat instead of reopening it.
    const caseParam = url.searchParams.get("case")?.toUpperCase();
    if (caseParam !== undefined) {
      url.searchParams.delete("case");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      if (isCourtCnr(caseParam)) setAskCase(caseParam);
    }
    // ?chat= (the sidebar's list, from another page): that chat, reopened.
    const chatParam = url.searchParams.get("chat");
    if (chatParam !== null) {
      url.searchParams.delete("chat");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      setAskChat(chatParam);
    }
    setChats(listChats());
    void checkLinked();
    const saved = localStorage.getItem("tareekh.lang");
    const asked = new URL(window.location.href).searchParams.get("lang");
    // ?lang= (a shared link, a case page's "new question") wins for this visit.
    const start: Lang = asked && asked in LANGS ? (asked as Lang) : saved && saved in LANGS ? (saved as Lang) : "hi";
    // Browser-only state (saved language, mic support) is read after hydration
    // on purpose: reading it during render would mismatch the server HTML.
    if (saved && saved === start) setPinned(start);
    setLang(start);
    setCanListen(capabilities.serverStt && micSupported() ? "server" : browserSpeechSupported() ? "browser" : "none");
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    // Voices load asynchronously in some browsers.
    window.speechSynthesis?.getVoices();
    if (!greeted.current) {
      greeted.current = true;
      greet(start);
    }
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
    // checkLinked runs once, on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capabilities.serverStt, greet]);

  // Leaving the home screen ends everything it started: the voice, an open
  // mic, a question on its way, and a mic about to re-open by itself.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      turnSeq.current += 1;
      micRef.current?.stop();
      inFlight.current?.abort();
      stopSpeaking();
    };
  }, []);

  // Back to this tab: show what was said in Telegram meanwhile.
  useEffect(() => {
    if (!linked) return;
    const onVisible = () => document.visibilityState === "visible" && void loadHistory(false);
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [linked, loadHistory]);

  const answerClaim = useCallback(
    async (yes: boolean) => {
      const token = claim;
      setClaim(null);
      if (!yes || !token) return;
      const res = await fetch("/api/v1/link/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: sid.current, token }) }).catch(() => null);
      if (!res?.ok) return setNotice(phrases(lang).codeBad);
      setLinked(true);
      announceLink(true);
      await loadHistory(true);
    },
    [claim, lang, loadHistory],
  );

  // Bring the newest message into view from its first line, so a long
  // answer is read from the start (the header and input bar stay clear).
  useEffect(() => {
    if (messages.length < 2) return;
    const bubbles = thread.current?.querySelectorAll("[data-message]");
    bubbles?.[bubbles.length - 1]?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [messages]);

  // Short notices (offline answer, mic refused, a code that didn't work) pass as toasts.
  useEffect(() => {
    if (notice) toast(notice, { id: "notice" });
  }, [notice]);

  useEffect(() => {
    setPageLang(lang);
  }, [lang]);

  useEffect(() => {
    if (pack.current?.lang === lang) return;
    const timer = setTimeout(() => {
      fetch(`/api/v1/offline-pack?lang=${lang}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((p: OfflinePack | null) => {
          if (p?.answers) pack.current = p;
        })
        .catch(() => {});
    }, 3000);
    return () => clearTimeout(timer);
  }, [lang]);

  const say = useCallback(async (turn: Sayable, opts: { tapped?: boolean } = {}): Promise<Spoken> => {
    // Read now: muting while the answer was on its way counts.
    if (mutedRef.current || !alive.current) return "done";
    const mine = ++sayToken.current;
    let url = turn.speech.url;
    if (turn.speech.engine === "on_request") {
      // Typed or tapped: only spoken when the person taps Listen, and only
      // then is the clip made (no clip: the browser's own voice).
      if (!opts.tapped) return "done";
      const requestId = turn.meta?.requestId;
      if (requestId && sid.current) {
        const res = await fetch("/api/v1/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: sid.current, requestId }),
        }).catch(() => null);
        const body = (await res?.json().catch(() => null)) as { url?: string | null } | null;
        url = body?.url ?? undefined;
      }
      if (mine !== sayToken.current || mutedRef.current || !alive.current) return "stopped";
    }
    setBlocked(null);
    setPhase("speaking");
    // With a headset in hands-free, someone may talk over it.
    micRef.current?.speaking();
    const restUrl = restUrls.get(turn);
    const restText = turn.speech.restText;
    const spoken = await speak({ url, text: turn.text, bcp47: LANGS[turn.lang].bcp47, rest: restText && restUrl ? { text: restText, url: restUrl } : undefined });
    if (mine === sayToken.current) {
      setPhase((p) => (p === "speaking" ? "idle" : p));
      // The phone wouldn't play it without a tap: offer one, instead of going on as if it was heard.
      if (spoken === "blocked" && alive.current) setBlocked(turn);
    }
    return spoken;
  }, []);

  const answerOffline = useCallback(
    (input: { text?: string; action?: string; choice?: string }, shown?: string, focus = false): boolean => {
      const turn = pack.current?.answers[offlineKey(input, confirming.current) ?? ""];
      if (!turn) return false;
      if (shown) push({ who: "you", text: shown, lang });
      confirming.current = turn.confirm?.cnr;
      setLang(turn.lang);
      push({ who: "tareekh", text: turn.text, lang: turn.lang, turn, focus });
      setNotice(ui(turn.lang).savedAnswer);
      setPhase((p) => (p === "thinking" ? "idle" : p));
      void say(turn);
      return true;
    },
    [lang, push, say],
  );

  /** Ask something. True when it was answered; false when it was ignored, couldn't be sent, or failed. */
  const send = useCallback(
    async (input: TurnInput, shown?: string): Promise<boolean> => {
      // One question at a time: a tap while an answer is on its way is ignored.
      if (inFlight.current) return false;
      // Pressed among the messages (Yes, a choice, a chip): the reply takes focus next.
      const fromList = focusIn(thread.current);
      // Most sends come from a tap: the moment to let replies play on iPhones.
      unlockAudio();
      if (!navigator.onLine) {
        if (answerOffline(input, shown, fromList)) return true;
        setNotice(l.offline);
        return false;
      }
      setNotice(null);
      setBlocked(null);
      const spokenTurn = Boolean(input.audio) || input.source === "browser";
      // A tap (button, chip) answers while the mic is open: the open recording is dropped.
      if (spokenTurn) stopSpeaking();
      else micRef.current?.stop();
      const seq = ++turnSeq.current;
      // Only the newest question's reply is used (and only while this screen is open).
      const fresh = () => seq === turnSeq.current && alive.current;
      const ctrl = new AbortController();
      inFlight.current = ctrl;
      // Never leave someone on "thinking": reading a photo takes longest.
      const timer = window.setTimeout(() => ctrl.abort(), input.image ? 45_000 : 25_000);
      // What was asked; a recording shows "…" until its words come back.
      const asked = shown ? nextId.current++ : undefined;
      if (shown) setMessages((prev) => [...prev, { id: asked!, who: "you", text: shown, lang, at: new Date().toISOString() }]);
      setPhase("thinking");
      const form = new FormData();
      form.set("sessionId", sid.current);
      if (pinned) form.set("lang", pinned);
      if (input.text) form.set("text", input.text);
      if (input.source) form.set("source", input.source);
      if (input.auto) form.set("auto", "1");
      if (input.confidence !== undefined) form.set("confidence", String(input.confidence));
      if (input.action) form.set("action", input.action);
      if (input.choice) form.set("choice", input.choice);
      // The case this chat is about; or, for a new chat's first question, a clean start.
      const about = input.cnr ?? chatCnr.current;
      if (about && !about.startsWith("PAPER-")) form.set("cnr", about);
      else if (!chatBegun.current) form.set("fresh", "1");
      chatBegun.current = true;
      if (input.audio) form.set("audio", input.audio, "speech.wav");
      if (input.image) form.set("image", input.image, input.image.name || "notice.jpg");
      let turn: TurnResult | undefined;
      let answered = false;
      try {
        const res = await fetch("/api/v1/turn", {
          method: "POST",
          body: form,
          headers: { Accept: "application/x-ndjson, application/json" },
          signal: ctrl.signal,
        });
        if (res.ok) {
          const { first, restUrl } = await readTurn<TurnResult>(res);
          restUrls.set(first, restUrl);
          turn = first;
        } else {
          const body = (await res.json().catch(() => null)) as { error?: { code?: string; requestId?: string } } | null;
          const code = body?.error?.code ?? "INTERNAL";
          // The server's own message is English: the person gets theirs.
          const text = code === "RATE_LIMITED" ? phrases(lang).rateLimited : code === "PAYLOAD_TOO_LARGE" && input.image ? ui(lang).photoTooBig : phrases(lang).error;
          if (fresh()) push({ who: "tareekh", text, lang, error: { code, requestId: body?.error?.requestId }, focus: fromList && focusFree(thread.current) });
        }
      } catch {
        // The network failed (or never answered): a saved answer, if there is one.
        if (fresh()) {
          answered = answerOffline(input, undefined, fromList && focusFree(thread.current));
          if (!answered) push({ who: "tareekh", text: phrases(lang).error, lang, error: { code: "NETWORK" }, focus: fromList && focusFree(thread.current) });
        }
      } finally {
        if (inFlight.current === ctrl) inFlight.current = null;
      }
      // Only noise, heard when the mic opened by itself: nothing to show or say.
      if (turn?.kind === "silent") {
        window.clearTimeout(timer);
        if (asked !== undefined) setMessages((prev) => prev.filter((m) => m.id !== asked));
        if (fresh()) {
          setPhase((p) => (p === "thinking" ? "idle" : p));
          micRef.current?.listened("no_speech", Boolean(input.auto));
        }
        return true;
      }
      // The "…" of a recording never stays: it becomes the words heard, or goes.
      if (input.audio && asked !== undefined) {
        const heard = turn?.transcript;
        setMessages((prev) => (heard ? prev.map((m) => (m.id === asked ? { ...m, text: heard } : m)) : prev.filter((m) => m.id !== asked)));
      }
      if (!turn) {
        window.clearTimeout(timer);
        if (fresh()) setPhase((p) => (p === "thinking" ? "idle" : p));
        return answered;
      }
      // A reply to a question that is no longer the newest is dropped.
      if (!fresh()) return false;
      confirming.current = turn.confirm?.cnr;
      setLang(turn.lang);
      // The person's words were in the language the answer came back in.
      if (asked !== undefined) setMessages((prev) => prev.map((m) => (m.id === asked ? { ...m, lang: turn.lang } : m)));
      push({ who: "tareekh", text: turn.text, lang: turn.lang, turn, focus: fromList && focusFree(thread.current) });
      if (turn.card) rememberCase(turn.card, turn.lang);
      if (isCourtCnr(turn.card?.cnr)) chatCnr.current = turn.card.cnr;
      setPhase("idle");
      if (spokenTurn) micRef.current?.listened("spoke", Boolean(input.auto));
      else micRef.current?.noteTap();
      const spoken = await say(turn);
      // A question asked of someone who is speaking: the mic decides whether to
      // listen again (hands-free, a real answer, not "say that again").
      if (fresh() && usedVoice.current) micRef.current?.replyEnded({ spoken, expectsReply: turn.expectsReply, noRelisten: NO_RELISTEN_KINDS.has(turn.kind) });
      return true;
    },
    [l.offline, lang, pinned, push, say, answerOffline],
  );

  // What the mic heard: sent like anything else, marked when the mic opened by itself.
  const onUtterance = useCallback(
    async (u: Utterance, info: HeardInfo) => {
      usedVoice.current = true;
      if (u.wav) await send({ audio: u.wav, auto: info.auto }, "…");
      else if (u.text) await send({ text: u.text, source: "browser", auto: info.auto, confidence: u.confidence }, u.text);
    },
    [send],
  );
  // The mic closed and no one spoke.
  const onNothing = useCallback(
    (info: HeardInfo) => {
      setPhase("idle");
      // Opened by itself and nobody spoke: stop listening quietly.
      if (info.auto) return;
      // A tap, then nothing: say so. (Browser recognition lets the server count it, so the second miss suggests a photo.)
      if (canListen === "browser") void send({ text: "…", source: "browser" });
      else push({ who: "tareekh", text: phrases(lang).retry, lang });
    },
    [canListen, lang, push, send],
  );
  const onMicError = useCallback(
    (kind: "denied" | "none") => {
      if (!alive.current) return;
      setPhase("idle");
      setNotice(kind === "denied" ? l.micDenied : l.noMic);
      focusTyping();
    },
    [focusTyping, l.micDenied, l.noMic],
  );
  const mic = useMic({ canListen, lang: pinned ?? lang, onUtterance, onNothing, onError: onMicError });
  useEffect(() => {
    micRef.current = mic;
  });
  const level = mic.level;
  const partial = mic.partial;
  // What the screen shows: the mic's listening, else thinking or speaking.
  const shownPhase: Phase = mic.listening ? "listening" : phase;
  useEffect(() => {
    phaseRef.current = shownPhase;
  }, [shownPhase]);
  const tapMic = useCallback(() => {
    // Inside the tap: lets the reply be played later, on iPhones too.
    unlockAudio();
    usedVoice.current = true;
    micRef.current?.toggle();
  }, []);

  // Every chat with a question in it is kept on this device, newest first.
  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (!chatId.current || !messages.some((m) => m.who === "you")) return;
    saveChat({ id: chatId.current, title: titleFor(messages), cnr: chatCnr.current, lang, updatedAt: new Date().toISOString(), messages });
  }, [messages, lang]);

  /** Stop whatever this chat had going: the voice, the mic, a question on its way. */
  const leaveChat = useCallback(() => {
    turnSeq.current += 1;
    micRef.current?.stop();
    inFlight.current?.abort();
    stopSpeaking();
    setPhase("idle");
    setBlocked(null);
    setEarlier([]);
    confirming.current = undefined;
  }, []);

  const newChat = useCallback(() => {
    leaveChat();
    chatId.current = crypto.randomUUID();
    chatCnr.current = undefined;
    chatBegun.current = false;
    setChatsOpen(false);
    // The chat just left is in the list now.
    setChats(listChats());
    // The greeting stays; everything after it goes.
    setMessages((prev) => (prev[0]?.who === "tareekh" && !prev[0].turn ? [prev[0]] : []));
    greet(pinned ?? lang);
    focusTyping();
  }, [focusTyping, greet, lang, leaveChat, pinned]);

  const openChat = useCallback(
    (c: SavedChat) => {
      leaveChat();
      chatId.current = c.id;
      chatCnr.current = c.cnr;
      // A chat with no court case (none yet, or one kept from a paper, which the
      // server cannot open by its id) starts clean on the server, so it never
      // answers about the case another chat left open.
      chatBegun.current = Boolean(c.cnr && !c.cnr.startsWith("PAPER-"));
      skipSave.current = true;
      nextId.current = Math.max(0, ...c.messages.map((m) => m.id)) + 1;
      setChatsOpen(false);
      if (!pinned) setLang(c.lang);
      setMessages(c.messages);
    },
    [leaveChat, pinned],
  );

  // The sidebar's conversations: open one, or start afresh, from beside the page.
  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<string | undefined>).detail;
      const kept = id ? listChats().find((c) => c.id === id) : undefined;
      if (kept) openChat(kept);
      else newChat();
    };
    window.addEventListener(OPEN_CHAT, on);
    return () => window.removeEventListener(OPEN_CHAT, on);
  }, [newChat, openChat]);

  // A chat asked for in the address (?chat=), once the first load is done.
  useEffect(() => {
    if (!askChat) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAskChat(null);
    const kept = listChats().find((c) => c.id === askChat);
    if (kept) openChat(kept);
  }, [askChat, openChat]);

  const deleteChat = (id: string) => {
    removeChat(id);
    setChats(listChats());
    if (id === chatId.current) newChat();
  };

  // A case page's "new question": back to that case's chat, or a new chat that opens it.
  useEffect(() => {
    if (!askCase) return;
    // Runs once the first load has set the session and language.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAskCase(null);
    const kept = chatForCase(askCase);
    if (kept) return openChat(kept);
    chatCnr.current = askCase;
    const title = recentCases().find((c) => c.cnr === askCase)?.title;
    usedVoice.current = false;
    void send({ action: "open_case", cnr: askCase, source: "typed" }, title ?? askCase);
  }, [askCase, openChat, send]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOthers(recentCases());
  }, [messages.length]);

  // The listening clock: from 0:00 each time the mic opens.
  useEffect(() => {
    if (shownPhase !== "listening") return;
    const start = performance.now();
    const tick = window.setInterval(() => setSecs(Math.floor((performance.now() - start) / 1000)), 250);
    return () => {
      window.clearInterval(tick);
      setSecs(0);
    };
  }, [shownPhase]);

  // Laptops: hold Space to speak, let go to stop. Not while typing in a box or on a button.
  useEffect(() => {
    let held = false;
    const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(el.tagName) || el.getAttribute("role") === "button");
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || e.altKey || e.ctrlKey || e.metaKey || typing(e.target) || document.querySelector("[role=dialog]")) return;
      e.preventDefault();
      if (phaseRef.current !== "idle" && phaseRef.current !== "speaking") return;
      held = true;
      unlockAudio();
      usedVoice.current = true;
      micRef.current?.start({ end: "hold" });
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space" || !held) return;
      held = false;
      e.preventDefault();
      micRef.current?.finish();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // One language for the whole app: this picker, the sidebar and the header
  // all save it the same way, and the screen follows whichever was used.
  const pickLang = (next: PhraseLang | null) => setChosenLang(next);
  const langNow = useRef(lang);
  useEffect(() => {
    langNow.current = lang;
  }, [lang]);
  useEffect(
    () =>
      onLangChange((next) => {
        setPinned(next);
        if (!next) return;
        if (next !== langNow.current) greet(next);
        setLang(next);
      }),
    [greet],
  );

  const submitTyped = async () => {
    const text = draft.trim();
    if (!text) return;
    usedVoice.current = false;
    setDraft("");
    // Not answered (offline, a failure): the words go back in the box to try again.
    if (!(await send({ text, source: "typed" }, text))) setDraft((d) => d || text);
  };

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    usedVoice.current = false;
    send({ image: await shrinkPhoto(file) }, `📷 ${l.photo}`);
  };

  const busy = shownPhase === "thinking";
  const started = messages.length > 1 || messages.some((m) => m.who === "you") || earlier.length > 0;
  const greeting = messages.find((m) => m.who === "tareekh");
  const sayChip = (text: string, label?: string) => {
    usedVoice.current = false;
    send({ text, source: "sample" }, label ?? text);
  };
  const replay = (m: Msg) => {
    const t = m.turn ?? (m.speech && { speech: m.speech, text: m.text, lang: m.lang });
    if (!t) return;
    unlockAudio();
    void say(t, { tapped: true });
  };
  // The reply the phone held back, played now that there is a tap.
  const playBlocked = () => {
    if (!blocked) return;
    unlockAudio();
    void say(blocked, { tapped: true });
  };
  const openChats = () => {
    setChats(listChats());
    setListedFrom(chatId.current);
    setChatsOpen(true);
  };
  const shownCard = caseTurn?.card;
  // Once the newest reply has no case card, the case file stays one tap away.
  const reopenCase = Boolean(shownCard) && !messages.find((m) => m.id === latestTareekhId)?.turn?.card;

  return (
    <div className="mx-auto flex w-full max-w-[90rem] flex-1 gap-8 px-4 sm:px-6 lg:px-10 min-[1400px]:pr-0">
      <h1 className="sr-only">Tareekh: {l.tagline}</h1>

      {/* The conversation */}
      <section aria-label={l.conversation} className={cn("relative mx-auto flex w-full max-w-[46rem] min-w-0 flex-1 flex-col", !started && "lg:justify-center")}>
        {/* Laptops: where you are, where the answers come from, and the case's own buttons. */}
        <div className={cn("hidden items-center justify-between gap-3 pt-5 pb-1 lg:flex", !started && "lg:absolute lg:inset-x-0 lg:top-0")}>
          <nav aria-label={l.ask} className="label flex min-w-0 items-center gap-2">
            <span className="shrink-0">{l.ask}</span>
            <span aria-hidden>/</span>
            <span className="truncate text-ink">{started ? titleFor(messages) || l.newQuestion : l.newQuestion}</span>
            <span className={cn("ml-1 inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 normal-case tracking-normal", capabilities.liveCourts ? "bg-forest-soft text-forest" : "bg-ledger text-ink2")}>
              <span aria-hidden className={cn("size-1.5 rounded-full", capabilities.liveCourts ? "bg-forest motion-safe:animate-pulse" : "bg-ink2/60")} />
              {capabilities.liveCourts ? a.live : a.sample}
            </span>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            {!started && chats.length > 0 && (
              // Before the first question the older chats sit up here, clear of the greeting.
              <button type="button" onClick={openChats} aria-haspopup="dialog" className="press inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink2 hover:bg-ledger/70 hover:text-ink">
                <History className="size-4" aria-hidden /> {l.chats}
              </button>
            )}
            {shownCard ? (
              <CaseTopActions lang={caseTurn.lang} title={shownCard.title} text={messages.find((m) => m.id === latestTareekhId)?.text ?? shownCard.title} url={`/case/${shownCard.cnr}?lang=${caseTurn.lang}`} remind={false} />
            ) : null}
            <button
              type="button"
              onClick={() => setAskingFresh((x) => !x)}
              aria-expanded={askingFresh}
              className="press inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink2 hover:bg-ledger/70 hover:text-ink"
            >
              <UserPlus className="size-4" aria-hidden /> {l.newPerson}
            </button>
          </div>
        </div>
        {askingFresh && (
          // A shared laptop passed to the next person: asked once, here, before it happens.
          <div role="group" aria-label={l.newPerson} className="enter z-10 mt-2 hidden rounded-2xl border bg-sheet p-4 shadow-soft lg:block">
            <p className="text-[1rem] text-ink">{l.newPersonAsk}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  newSession();
                  forgetAllCases();
                  window.location.reload();
                }}
                className="h-11 rounded-lg px-5"
              >
                {l.newPersonYes}
              </Button>
              <Button variant="ghost" onClick={() => setAskingFresh(false)} className="h-11 rounded-lg px-5">
                {l.no}
              </Button>
            </div>
          </div>
        )}
        {(started || chats.length > 0) && (
          // Older chats, and a new one: always one tap away, just under the header.
          <div className={cn("z-10 -mx-1 flex items-center justify-between gap-2 px-1 py-2", started ? "sticky top-[var(--header-h)] border-b border-rule bg-paper" : "lg:hidden")}>
            <button type="button" onClick={openChats} aria-haspopup="dialog" className="press inline-flex h-10 items-center gap-2 rounded-lg px-3 font-mono text-[0.75rem] tracking-[0.04em] text-ink2 uppercase hover:bg-ledger/70 hover:text-ink">
              <History className="size-4" aria-hidden /> {l.chats}
            </button>
            {started && (
              <button
                type="button"
                onClick={newChat}
                className="press inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-forest hover:bg-forest-soft"
              >
                <SquarePen className="size-4" aria-hidden /> {l.newChat}
              </button>
            )}
          </div>
        )}
        <div ref={thread} className={cn("flex-1", !started && "lg:flex-none")} aria-live="polite">
          {claim && (
            <div className="enter mt-6 rounded-2xl border bg-sheet p-5 shadow-soft" role="alertdialog" aria-label={l.tgContinue}>
              <p className="text-[1.05rem] text-ink">{l.tgClaimAsk}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={() => void answerClaim(true)} className="h-11 rounded-lg px-6">
                  {l.tgClaimYes}
                </Button>
                <Button variant="ghost" onClick={() => void answerClaim(false)} className="h-11 rounded-lg px-5">
                  {l.no}
                </Button>
              </div>
            </div>
          )}

          {!started ? (
            <Welcome
              greeting={greeting}
              lang={lang}
              demo={demo}
              onListen={() => greeting && replay(greeting)}
              onTry={(d) => sayChip(d.text)}
              onSampleOrder={() => {
                usedVoice.current = false;
                send({ action: "sample_order" }, `📄 ${l.sampleOrder}`);
              }}
            />
          ) : (
            <div className="pt-6 pb-8">
              {earlier.length > 0 && (
                // What was said before (both channels): the same bubbles, smaller and quieter.
                <ol className="mb-8 space-y-2 border-b border-rule pb-6" aria-label={l.tgLinked}>
                  {earlier.map((m, i) => (
                    <li
                      key={`${m.at}-${i}`}
                      className={cn(
                        "w-fit max-w-[min(85%,34rem)] rounded-2xl px-3.5 py-2 text-sm [overflow-wrap:anywhere]",
                        m.who === "you" ? "ml-auto rounded-br-md bg-ledger text-ink" : "rounded-tl-md border bg-sheet text-ink/80",
                      )}
                    >
                      {m.text}
                    </li>
                  ))}
                </ol>
              )}
              {messages.map((m, i) => (
                // A new speaker starts a new group; the same speaker again stays close.
                <div key={m.id} data-message className={cn("scroll-mt-32 scroll-mb-56", i > 0 && (messages[i - 1].who === m.who ? "mt-3" : "mt-7"))}>
                  <Message
                    msg={m}
                    isLatest={m.id === latestTareekhId}
                    // "Replay" only for what was already spoken; a typed reply waits for "Listen".
                    replayLabel={m.turn && m.turn.speech.engine !== "on_request" ? ui(m.lang).replay : ui(m.lang).listen}
                    onReplay={() => replay(m)}
                    onChoice={(o) => send({ action: "choose", choice: o.cnr }, o.label)}
                    onConfirm={(yes) => send({ action: yes ? "yes" : "no" }, yes ? ui(m.lang).yes : ui(m.lang).no)}
                    onSay={sayChip}
                  >
                    {m.turn?.card && m.id === latestTareekhId && (
                      // On wide screens the full case file is already open beside the conversation.
                      <div className="min-[1400px]:hidden">
                        <CasePreview card={m.turn.card} lang={m.turn.lang} onOpen={() => setCaseOpen(true)} onRemind={() => sayChip(ui(m.turn!.lang).remind)} />
                      </div>
                    )}
                  </Message>
                </div>
              ))}
              {shownPhase === "listening" && partial && (
                // Words heard so far: the person's own bubble, still being written.
                <p className="enter mt-7 ml-auto w-fit max-w-[min(85%,34rem)] rounded-2xl rounded-br-md border border-dashed border-verm/40 bg-verm-soft/40 px-4 py-3 text-base leading-relaxed text-ink/70 [overflow-wrap:anywhere]">
                  {partial}
                </p>
              )}
              {busy && (
                <div className="mt-7">
                  {/* About a case already open here: the steps it takes; otherwise the dots. */}
                  <Typing label={l.thinking} title={caseTurn ? a.lookingUp : undefined} steps={caseTurn ? a.steps : undefined} />
                </div>
              )}
            </div>
          )}
        </div>

        {/* The input bar stays at the bottom edge while the conversation scrolls. Only its
            top edge fades; the mic switches and the box sit on solid paper, never over words. */}
        <div className="sticky bottom-0 z-20 -mx-1 bg-[linear-gradient(to_top,var(--paper)_calc(100%-1.5rem),transparent)] px-1 pt-6 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
          {!online && (
            <p className="mb-2 flex items-center gap-2 rounded-lg bg-verm-soft px-4 py-2.5 text-[0.95rem] text-verm" role="alert">
              <WifiOff className="size-4" aria-hidden /> {l.offline}
            </p>
          )}
          {((blocked && !muted) || (reopenCase && shownCard)) && (
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {blocked && !muted && (
                <button type="button" onClick={playBlocked} lang={blocked.lang} className="press enter inline-flex h-11 items-center gap-2 rounded-lg bg-forest px-5 font-semibold text-on-forest hover:bg-forest/90">
                  <Volume2 className="size-5" aria-hidden /> {ui(blocked.lang).tapToListen}
                </button>
              )}
              {reopenCase && shownCard && (
                // Wide screens already show the case file beside the conversation.
                <button
                  type="button"
                  onClick={() => setCaseOpen(true)}
                  aria-haspopup="dialog"
                  className="press inline-flex h-10 max-w-full min-w-0 items-center gap-2 rounded-lg border bg-sheet px-3.5 text-sm font-medium text-ink/85 shadow-soft hover:border-forest/40 hover:text-ink min-[1400px]:hidden"
                >
                  <PanelRightOpen className="size-4 shrink-0 text-forest" aria-hidden />
                  <span className="truncate">
                    {l.openCase} · <span lang={caseTurn?.lang}>{shownCard.title}</span>
                  </span>
                </button>
              )}
            </div>
          )}
          {canListen !== "none" && (shownPhase === "listening" || shownPhase === "speaking") && (
            // A large Stop whenever the mic or the voice is on (the switches sit in the box).
            <div className="mb-2 flex justify-end">
              <StopButton lang={lang} onStop={() => (mic.stop(), setPhase("idle"))} />
            </div>
          )}
          <Composer
            draft={draft}
            onDraft={setDraft}
            onSubmit={submitTyped}
            phase={shownPhase}
            level={level}
            micLabel={mic.mode === "hold" ? MIC_WORDS[lang].holdToTalk : undefined}
            onMic={{
              press: () => {
                usedVoice.current = true;
                mic.press();
              },
              release: mic.release,
              toggle: tapMic,
            }}
            onPhoto={() => {
              unlockAudio();
              fileInput.current?.click();
            }}
            muted={muted}
            onToggleMute={() => {
              const next = !muted;
              mutedRef.current = next;
              if (next) stopSpeaking();
              setMuted(next);
            }}
            languageButton={
              <span ref={langButtonWrap}>
                {/* Phones: just the icon here, to leave room for the mic's switches; its name is read out. */}
                <LanguageButton lang={lang} pinned={pinned} onOpen={() => setLangOpen(true)} className="max-sm:px-2.5 max-sm:[&>span]:hidden" />
              </span>
            }
            labels={l}
            focusKey={focusKey}
            switches={canListen !== "none" ? <MicModeSwitches mic={mic} lang={lang} showHeadset={canListen === "server"} className="flex-nowrap" /> : undefined}
            intro={started ? undefined : mic.mode === "hold" ? { label: MIC_WORDS[lang].holdToTalk, short: MIC_WORDS[lang].holdToTalk } : { label: a.tapSpeak, short: l.tapToSpeak }}
          />
          <p className={cn("mt-2 text-center text-xs font-medium", shownPhase === "listening" ? "text-verm" : "text-ink2")} aria-live="polite">
            {shownPhase === "listening" ? (
              <>
                <span className="tnum">
                  {a.listeningIn(LANGS[pinned ?? lang].native, !pinned)} · {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
                </span>
                <span className="block text-ink2">{mic.mode === "hold" ? MIC_WORDS[lang].holding : a.stopHint}</span>
              </>
            ) : micHintText(mic.hint, lang) && shownPhase === "idle" ? (
              <span className="text-ink">{micHintText(mic.hint, lang)}</span>
            ) : (
              <>
                {shownPhase === "speaking" ? l.speaking : shownPhase === "thinking" ? l.thinking : mic.mode === "hold" ? MIC_WORDS[lang].holdToTalk : l.tapToSpeak}
                <span className="hidden text-ink2/80 sm:inline"> · {l.disclaimer}</span>
              </>
            )}
          </p>
          <input ref={fileInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
        </div>
      </section>

      {/* Wide screens: the full case file stays open beside the conversation. */}
      {shownCard && (
        <aside aria-label={l.caseFile} className="sticky top-[var(--header-h)] hidden h-[calc(100dvh-var(--header-h))] w-[25rem] shrink-0 overflow-y-auto border-l border-rule bg-sheet/60 px-6 py-6 [scrollbar-width:thin] min-[1400px]:block 2xl:w-[28rem]">
          <div className="mb-4 flex items-center justify-between">
            <p className="label">{l.caseFile}</p>
          </div>
          <CaseFile key={shownCard.cnr + shownCard.next?.date} card={shownCard} lang={caseTurn.lang} onSay={sayChip} others={others.filter((c) => c.cnr !== shownCard.cnr)} />
        </aside>
      )}
      {!shownCard && (
        // Before a case is found: where it will open, and the cases already saved here.
        <aside aria-label={l.caseFile} className="sticky top-[var(--header-h)] hidden h-[calc(100dvh-var(--header-h))] w-[25rem] shrink-0 overflow-y-auto border-l border-rule bg-sheet/60 px-6 py-6 [scrollbar-width:thin] min-[1400px]:block 2xl:w-[28rem]">
          <p className="label mb-4">{l.caseFile}</p>
          <div className="grid place-items-center rounded-2xl border border-dashed px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-ledger text-ink2">
              <FolderOpen className="size-5" aria-hidden />
            </span>
            <p className="mt-4 font-semibold text-ink">{a.opensHere}</p>
            <p className="mt-1.5 max-w-[28ch] text-sm leading-relaxed text-ink2">{a.opensHereText}</p>
          </div>
          {others.length > 0 && (
            <section aria-label={a.otherCases} className="mt-6">
              <h2 className="label mb-2">{a.otherCases}</h2>
              <ul className="divide-y divide-rule rounded-2xl border bg-sheet px-4">
                {others.slice(0, 5).map((c) => (
                  <li key={c.cnr}>
                    <a href={`/case/${c.cnr}?lang=${lang}`} className="press -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 hover:bg-paper">
                      <span className="min-w-0">
                        <span lang={c.lang} className="block truncate text-[0.95rem] font-medium text-ink">
                          {c.title}
                        </span>
                        <span className="block truncate text-xs text-ink2">{c.court}</span>
                      </span>
                      <span className="tnum shrink-0 text-sm text-ink2">{c.nextDate ? shortDate(c.nextDate, lang) : a.decided}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      )}

      {/* Narrower screens: the full case file in a drawer (phone) or dialog. */}
      {shownCard && (
        <ResponsiveSheet open={caseOpen} onOpenChange={setCaseOpen} title={shownCard.title} closeLabel={l.close} wide>
          <CaseFile key={shownCard.cnr + shownCard.next?.date} card={shownCard} lang={caseTurn.lang} onSay={(text) => (setCaseOpen(false), sayChip(text))} />
        </ResponsiveSheet>
      )}

      <ResponsiveSheet open={chatsOpen} onOpenChange={setChatsOpen} title={l.chats} closeLabel={l.close}>
        <ChatList chats={chats} current={listedFrom} bcp47={LANGS[lang].bcp47} labels={l} onOpen={openChat} onNew={newChat} onDelete={deleteChat} />
      </ResponsiveSheet>

      <LanguageSheet open={langOpen} onClose={closeLang} lang={lang} pinned={pinned} langs={CHIP_LANGS} onPick={pickLang} />
    </div>
  );
}
