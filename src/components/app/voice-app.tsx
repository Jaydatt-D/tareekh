"use client";

// The litigant app. One big mic; everything else is optional.
//
//   tap mic → speak → Tareekh reads back what it understood → "haan" →
//   the answer is spoken and shown as a case card (date board, route,
//   last/next) → follow-up questions by voice or by tapping a chip.
//
// Listening uses the server's speech-to-text when a key is set (recorded
// 16 kHz WAV), the browser's own recognition when it is not, and typing or
// sample sentences when neither is available. When a reply asks a question
// and the person was speaking, the mic re-opens by itself: no reading needed.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, FileText, Keyboard, Mic, Send, Square, Volume2, VolumeX, WifiOff } from "lucide-react";
import type { TurnResult } from "@/services/turn-service";
import type { OfflinePack } from "@/services/offline-pack";
import { offlineKey } from "@/core/offline-key";
import type { Lang, PhraseLang } from "@/core/domain/types";
import { displayCnr } from "@/core/cnr/cnr";
import { LANGS } from "@/core/i18n/languages";
import { phrases } from "@/core/i18n/phrases";
import { ui } from "@/core/i18n/ui";
import { CaseFile } from "@/components/app/case-file";
import { LanguageButton, LanguageSheet } from "@/components/app/language-sheet";
import { browserRecognize, browserSpeechSupported, MicDeniedError, micSupported, readTurn, recordUtterance, speak, stopSpeaking, type ListenHandle } from "@/components/app/voice-io";
import { rememberCase } from "@/components/app/recent-cases";
import { shrinkPhoto } from "@/components/app/shrink-photo";
import { announceLink, sessionId } from "@/components/app/session";
import { cn } from "@/lib/utils";

type Msg = { id: number; who: "tareekh" | "you"; text: string; lang: Lang; turn?: TurnResult; speech?: TurnResult["speech"]; error?: { code: string; requestId?: string } };
/** Where the second part of each reply can be played from, once it is ready. */
const restUrls = new WeakMap<object, Promise<string | null>>();

type Phase = "idle" | "listening" | "thinking" | "speaking";
type HistoryLine = { at: string; channel: string; who: "you" | "tareekh"; text: string };
type Capabilities = { serverStt: boolean; serverTts: boolean };

const CHIP_LANGS: PhraseLang[] = ["hi", "en", "bn", "mr", "ta", "te", "kn", "ml", "gu", "pa"];


export function VoiceApp({ demo, capabilities }: { demo: { lang: Lang; text: string }[]; capabilities: Capabilities }) {
  const [lang, setLang] = useState<Lang>("hi");
  const [pinned, setPinned] = useState<Lang | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [level, setLevel] = useState(0);
  const [partial, setPartial] = useState("");
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [muted, setMuted] = useState(false);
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
  const langButtonWrap = useRef<HTMLSpanElement>(null);
  const closeLang = useCallback(() => {
    setLangOpen(false);
    // Focus goes back to the button that opened the sheet.
    langButtonWrap.current?.querySelector("button")?.focus({ preventScroll: true });
  }, []);

  const sid = useRef<string>("");
  const listen = useRef<ListenHandle | null>(null);
  const nextId = useRef(1);
  const usedVoice = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // Today's answers for the sample conversations, for when the network fails.
  const pack = useRef<OfflinePack | null>(null);
  // The case the last answer asked "is this your case?" about.
  const confirming = useRef<string | undefined>(undefined);
  const greeted = useRef(false);
  // Set when a tap (button, chip) answers while the mic is open: the open
  // recording is then dropped instead of being sent as an extra turn.
  const superseded = useRef(false);
  const startListeningRef = useRef<(auto?: boolean) => void>(() => undefined);

  const l = ui(lang);
  const latest = useMemo(() => [...messages].reverse().find((m) => m.turn)?.turn, [messages]);
  const caseTurn = useMemo(() => [...messages].reverse().find((m) => m.turn?.card)?.turn, [messages]);
  // The newest answer is shown large and keeps its buttons; older ones step back.
  const latestTareekhId = useMemo(() => {
    const withTurn = [...messages].reverse().find((m) => m.turn && m.turn === latest);
    return withTurn?.id ?? [...messages].reverse().find((m) => m.who === "tareekh")?.id;
  }, [messages, latest]);

  const push = useCallback((m: Omit<Msg, "id">) => setMessages((prev) => [...prev, { ...m, id: nextId.current++ }]), []);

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
    void checkLinked();
    const saved = localStorage.getItem("tareekh.lang");
    const start: Lang = saved && saved in LANGS ? (saved as Lang) : "hi";
    // Browser-only state (saved language, mic support) is read after hydration
    // on purpose: reading it during render would mismatch the server HTML.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setPinned(start);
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
      fetch(`/api/v1/greet?lang=${start}`)
        .then((r) => r.json())
        .then((g: { text: string; lang: Lang; speech?: TurnResult["speech"] }) => push({ who: "tareekh", text: g.text, lang: g.lang, speech: g.speech ?? { engine: "browser" } }))
        .catch(() => push({ who: "tareekh", text: phrases(start).greet, lang: start, speech: { engine: "browser" } }));
    }
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
    // checkLinked runs once, on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capabilities.serverStt, push]);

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

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, partial]);

  // On phones the page itself scrolls: bring the newest message up into view,
  // from its first line, so a long answer is read from the start.
  useEffect(() => {
    if (messages.length < 2 || window.matchMedia("(min-width: 1024px)").matches) return;
    const bubbles = scroller.current?.querySelectorAll("[data-message]");
    bubbles?.[bubbles.length - 1]?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    document.documentElement.lang = lang;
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

  const say = useCallback(
    async (turn: Pick<TurnResult, "speech" | "text" | "lang"> & { meta?: TurnResult["meta"] }, opts: { tapped?: boolean } = {}) => {
      if (muted) return;
      let url = turn.speech.url;
      if (turn.speech.engine === "on_request") {
        // Typed or tapped: only spoken when the person taps Listen, and only
        // then is the clip made (no clip: the browser's own voice).
        if (!opts.tapped) return;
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
      }
      setPhase("speaking");
      const restUrl = restUrls.get(turn);
      const restText = turn.speech.restText;
      await speak({ url, text: turn.text, bcp47: LANGS[turn.lang].bcp47, rest: restText && restUrl ? { text: restText, url: restUrl } : undefined });
      setPhase((p) => (p === "speaking" ? "idle" : p));
    },
    [muted],
  );

  const answerOffline = useCallback(
    (input: { text?: string; action?: string; choice?: string }, shown?: string): boolean => {
      const turn = pack.current?.answers[offlineKey(input, confirming.current) ?? ""];
      if (!turn) return false;
      if (shown) push({ who: "you", text: shown, lang });
      confirming.current = turn.confirm?.cnr;
      setLang(turn.lang);
      push({ who: "tareekh", text: turn.text, lang: turn.lang, turn });
      setNotice(ui(turn.lang).savedAnswer);
      void say(turn).then(() => setPhase((p) => (p === "thinking" ? "idle" : p)));
      return true;
    },
    [lang, push, say],
  );

  const send = useCallback(
    async (input: { text?: string; audio?: Blob; image?: File; action?: string; choice?: string; source?: string }, shown?: string) => {
      if (!navigator.onLine) {
        if (answerOffline(input, shown)) return;
        setNotice(l.offline);
        return;
      }
      setNotice(null);
      stopSpeaking();
      if (!input.audio && input.source !== "browser" && listen.current) {
        superseded.current = true;
        listen.current.stop();
      }
      if (shown) push({ who: "you", text: shown, lang });
      setPhase("thinking");
      const form = new FormData();
      form.set("sessionId", sid.current);
      if (pinned) form.set("lang", pinned);
      if (input.text) form.set("text", input.text);
      if (input.source) form.set("source", input.source);
      if (input.action) form.set("action", input.action);
      if (input.choice) form.set("choice", input.choice);
      if (input.audio) form.set("audio", input.audio, "speech.wav");
      if (input.image) form.set("image", input.image, input.image.name || "notice.jpg");
      try {
        const res = await fetch("/api/v1/turn", {
          method: "POST",
          body: form,
          headers: { Accept: "application/x-ndjson, application/json" },
          // Never leave someone on "thinking": reading a photo takes longest.
          signal: AbortSignal.timeout(input.image ? 45_000 : 25_000),
        });
        if (!res.ok) {
          const body = await res.json();
          const code = body?.error?.code ?? "INTERNAL";
          const text = code === "RATE_LIMITED" ? phrases(lang).rateLimited : code === "PAYLOAD_TOO_LARGE" ? body.error.message : phrases(lang).error;
          push({ who: "tareekh", text, lang, error: { code, requestId: body?.error?.requestId } });
          setPhase("idle");
          return;
        }
        const { first: turn, restUrl } = await readTurn<TurnResult>(res);
        restUrls.set(turn, restUrl);
        if (turn.transcript && input.audio) {
          setMessages((prev) => {
            const copy = [...prev];
            for (let i = copy.length - 1; i >= 0; i--) {
              if (copy[i].who === "you" && copy[i].text === "…") {
                copy[i] = { ...copy[i], text: turn.transcript! };
                break;
              }
            }
            return copy;
          });
        }
        confirming.current = turn.confirm?.cnr;
        setLang(turn.lang);
        push({ who: "tareekh", text: turn.text, lang: turn.lang, turn });
        if (turn.card) rememberCase(turn.card, turn.lang);
        await say(turn);
        // A question was asked of someone who is speaking: listen again, hands-free.
        if (turn.expectsReply && usedVoice.current && canListen !== "none") {
          setTimeout(() => startListeningRef.current(true), 250);
        }
        setPhase((p) => (p === "thinking" ? "idle" : p));
      } catch {
        // The network failed (or never answered): a saved answer, if there is one.
        if (answerOffline(input)) return;
        push({ who: "tareekh", text: phrases(lang).error, lang, error: { code: "NETWORK" } });
        setPhase("idle");
      }
    },
    // startListening is defined below and stable enough for this use.
     
    [l.offline, lang, pinned, push, say, canListen, answerOffline],
  );

  const startListening = useCallback(async (auto = false) => {
    if (phase === "listening") {
      listen.current?.stop();
      return;
    }
    stopSpeaking();
    setNotice(null);
    usedVoice.current = true;
    superseded.current = false;
    try {
      if (canListen === "server") {
        setPhase("listening");
        const handle = await recordUtterance({ onLevel: setLevel });
        listen.current = handle;
        const u = await handle.done;
        listen.current = null;
        if (superseded.current) return;
        if (!u.heardSpeech || !u.wav) {
          setPhase("idle");
          // Re-opened by itself and nobody spoke: just stop listening quietly.
          if (!auto) push({ who: "tareekh", text: phrases(lang).retry, lang });
          return;
        }
        push({ who: "you", text: "…", lang });
        await send({ audio: u.wav });
      } else if (canListen === "browser") {
        setPhase("listening");
        setPartial("");
        const handle = browserRecognize(LANGS[pinned ?? lang].bcp47, { onPartial: setPartial, onLevel: setLevel });
        listen.current = handle;
        const u = await handle.done;
        listen.current = null;
        setPartial("");
        if (superseded.current) return;
        if (!u.text && auto) {
          setPhase("idle");
          return;
        }
        if (!u.text) {
          // Nothing was heard: let the server count it, so the second miss suggests a photo.
          await send({ text: "…", source: "browser" });
          return;
        }
        await send({ text: u.text, source: "browser" }, u.text);
      } else {
        setTyping(true);
        setNotice(l.noMic);
      }
    } catch (err) {
      setPhase("idle");
      setLevel(0);
      setNotice(err instanceof MicDeniedError || (err as Error)?.name === "NotAllowedError" ? l.micDenied : l.noMic);
      setTyping(true);
    }
  }, [canListen, l.micDenied, l.noMic, lang, phase, pinned, push, send]);
  useEffect(() => {
    startListeningRef.current = (auto?: boolean) => void startListening(auto);
  }, [startListening]);

  const pickLang = (next: PhraseLang | null) => {
    setPinned(next);
    if (next) {
      setLang(next);
      localStorage.setItem("tareekh.lang", next);
    } else {
      localStorage.removeItem("tareekh.lang");
    }
  };

  const submitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    usedVoice.current = false;
    setDraft("");
    send({ text, source: "typed" }, text);
  };

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    usedVoice.current = false;
    send({ image: await shrinkPhoto(file) }, `📷 ${l.photo}`);
  };

  const busy = phase === "thinking";
  const started = messages.length > 1;

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 pb-48 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:gap-10 lg:pb-10">
      <h1 className="sr-only">Tareekh: {l.tagline}</h1>
      {/* Conversation column */}
      <section className={cn("flex min-w-0 flex-col lg:sticky lg:top-20 lg:h-[calc(100dvh-7rem)] lg:min-h-[38dvh]", started && "min-h-[38dvh]")} aria-label="Conversation">
        <div className="flex items-center justify-between gap-3">
          <span ref={langButtonWrap}>
            <LanguageButton lang={lang} pinned={pinned} onOpen={() => setLangOpen(true)} />
          </span>
        </div>

        <div ref={scroller} className="mt-5 flex-1 space-y-5 overflow-y-auto pr-1 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]" aria-live="polite">
          {earlier.length > 0 && (
            <ol className="space-y-2 border-b border-border pb-4" aria-label={l.tgLinked}>
              {earlier.map((m, i) => (
                <li key={`${m.at}-${i}`} className={cn("max-w-[90%] text-base [overflow-wrap:anywhere]", m.who === "you" ? "ml-auto text-right text-ink/70" : "text-muted-foreground")}>
                  {m.text}
                </li>
              ))}
            </ol>
          )}
          {messages.map((m) => (
            <div key={m.id} data-message className="scroll-mt-24">
            <Line
              msg={m}
              onSay={(text) => send({ text, source: "sample" }, text)}
              onReplay={() => {
                const t = m.turn ?? (m.speech && { speech: m.speech, text: m.text, lang: m.lang });
                if (t) void say(t, { tapped: true });
              }}
              // "Replay" only for what was already spoken; a typed reply waits for "Listen".
              replayLabel={m.turn && m.turn.speech.engine !== "on_request" ? ui(m.lang).replay : ui(m.lang).listen}
              onChoice={(o) => send({ action: "choose", choice: o.cnr }, o.label)}
              onConfirm={(yes) => send({ action: yes ? "yes" : "no" }, yes ? ui(m.lang).yes : ui(m.lang).no)}
              isLatest={m.id === latestTareekhId}
              alone={!started}
            />
            </div>
          ))}
          {phase === "listening" && partial && <p className="display enter ml-auto max-w-[90%] text-right text-[1.4rem] text-ink/60">{partial}</p>}
          {busy && (
            <div className="flex items-center gap-1.5 py-1 text-stamp" role="status" aria-label={l.thinking}>
              <span className="think-dot size-2.5 rounded-full bg-current" />
              <span className="think-dot size-2.5 rounded-full bg-current" />
              <span className="think-dot size-2.5 rounded-full bg-current" />
              <span className="ml-2 text-sm text-muted-foreground">{l.thinking}</span>
            </div>
          )}
        </div>

        {latest?.followUps && (phase === "idle" || phase === "speaking") && (
          <div className="mt-4 flex flex-wrap gap-2">
            {latest.followUps.slice(0, 3).map((f) => (
              <button key={f.key} type="button" onClick={() => send({ text: f.say, source: "sample" }, f.label)} className="press min-h-11 rounded-full bg-card px-4 py-2 text-[0.95rem] font-medium text-ink ring-1 ring-border hover:text-stamp hover:ring-stamp/40">
                {f.label}
              </button>
            ))}
          </div>
        )}

        {claim && (
          <div className="enter mt-4 rounded-2xl bg-card p-4 lift-sm" role="alertdialog" aria-label={l.tgContinue}>
            <p className="text-[1.05rem] text-ink">{l.tgClaimAsk}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => void answerClaim(true)} className="press h-11 rounded-full bg-stamp px-5 font-semibold text-white hover:bg-stamp/90">
                {l.tgClaimYes}
              </button>
              <button type="button" onClick={() => void answerClaim(false)} className="press h-11 rounded-full px-5 font-semibold text-muted-foreground hover:bg-paper">
                {l.no}
              </button>
            </div>
          </div>
        )}
        {notice && (
          <p className="enter mt-4 rounded-2xl bg-amber-soft px-4 py-3 text-[0.95rem] text-amber" role="status">
            {notice}
          </p>
        )}
        {!online && (
          <p className="mt-4 flex items-center gap-2 rounded-2xl bg-tareekh/10 px-4 py-3 text-[0.95rem] text-tareekh" role="alert">
            <WifiOff className="size-4" aria-hidden /> {l.offline}
          </p>
        )}

        {/* Mic dock: a floating layer on phones, inline on desktop. */}
        <div className={cn("fixed inset-x-0 bottom-0 z-20 px-3 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] lg:static lg:mt-5 lg:bg-transparent lg:p-0 lg:backdrop-blur-none lg:before:hidden", "dock")}>
          {typing && (
            <form onSubmit={submitTyped} className="enter mx-auto mb-3 flex max-w-md gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`${l.typePlaceholder}…`}
                aria-label={l.typeInstead}
                name="question"
                autoComplete="off"
                className="h-12 min-w-0 flex-1 rounded-full bg-card px-5 text-base ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-stamp"
                maxLength={500}
              />
              <button type="submit" disabled={!draft.trim() || busy} className="press grid size-12 place-items-center rounded-full bg-stamp text-white disabled:opacity-40" aria-label={l.send}>
                <Send className="size-5" aria-hidden />
              </button>
            </form>
          )}
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <div className="flex flex-1 gap-1">
              <DockButton label={l.photo} caption={l.photoShort} onClick={() => fileInput.current?.click()} disabled={busy}>
                <Camera className="size-[1.35rem]" aria-hidden />
              </DockButton>
              <DockButton label={l.typeInstead} caption={l.typeShort} onClick={() => setTyping((t) => !t)} pressed={typing}>
                <Keyboard className="size-[1.35rem]" aria-hidden />
              </DockButton>
            </div>
            <MicButton phase={phase} level={level} onClick={() => startListening()} disabled={busy} labels={l} />
            <div className="flex flex-1 justify-end">
              <DockButton
                label={muted ? l.speakerOff : l.replay}
                onClick={() => {
                  if (!muted) stopSpeaking();
                  setMuted((m) => !m);
                }}
                pressed={muted}
              >
                {muted ? <VolumeX className="size-[1.35rem]" aria-hidden /> : <Volume2 className="size-[1.35rem]" aria-hidden />}
              </DockButton>
            </div>
          </div>
          <p className={cn("mt-2 text-center text-sm font-semibold transition-colors", phase === "listening" ? "text-tareekh" : "text-muted-foreground")} aria-live="polite">
            {phase === "listening" ? l.listening : phase === "speaking" ? l.speaking : phase === "thinking" ? l.thinking : l.tapToSpeak}
          </p>
          <input ref={fileInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
        </div>
      </section>

      {/* Case file column */}
      <section aria-label="Case file" className={cn("min-w-0", (caseTurn?.card || started) && "hidden lg:block")}>
        {caseTurn?.card ? (
          <CaseFile key={caseTurn.card.cnr + caseTurn.card.next?.date} card={caseTurn.card} lang={caseTurn.lang} onSay={(text) => send({ text, source: "sample" }, text)} />
        ) : (
          <EmptyCaseFile
            lang={lang}
            demo={demo}
            onTry={(d) => {
              usedVoice.current = false;
              send({ text: d.text, source: "sample" }, d.text);
            }}
            onSampleOrder={() => {
              usedVoice.current = false;
              send({ action: "sample_order" }, `📄 ${l.sampleOrder}`);
            }}
          />
        )}
      </section>

      <LanguageSheet
        open={langOpen}
        onClose={closeLang}
        lang={lang}
        pinned={pinned}
        langs={CHIP_LANGS}
        onPick={pickLang}
      />
    </div>
  );
}

function DockButton({ label, caption, onClick, children, pressed, disabled }: { label: string; caption?: string; onClick: () => void; children: React.ReactNode; pressed?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cn("press flex min-h-[56px] w-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl text-ink hover:bg-ink/5 disabled:opacity-40", pressed && "bg-ink/10")}
    >
      {children}
      {caption && (
        <span aria-hidden className="max-w-full truncate text-[0.72rem] leading-tight font-semibold text-ink/70">
          {caption}
        </span>
      )}
    </button>
  );
}

function MicButton({ phase, level, onClick, disabled, labels }: { phase: Phase; level: number; onClick: () => void; disabled: boolean; labels: ReturnType<typeof ui> }) {
  const listening = phase === "listening";
  return (
    <div className="relative grid size-[96px] shrink-0 place-items-center">
      <span aria-hidden className="mic-level absolute inset-0 rounded-full bg-tareekh/15" style={{ transform: `scale(${listening ? 1 + level * 0.55 : 0.8})`, opacity: listening ? 1 : 0 }} />
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={listening ? labels.stop : labels.tapToSpeak}
        className={cn(
          "press relative grid size-[84px] place-items-center rounded-full disabled:opacity-50",
          listening
            ? "bg-tareekh text-white shadow-[0_12px_28px_-10px_color-mix(in_srgb,var(--tareekh)_75%,transparent)]"
            : "bg-ink text-signal shadow-[0_0_0_6px_var(--board),0_14px_28px_-10px_color-mix(in_srgb,var(--ink)_70%,transparent)] hover:bg-ink/92",
        )}
      >
        {listening ? <Square className="size-7 fill-current" aria-hidden /> : <Mic className="size-9" aria-hidden />}
      </button>
    </div>
  );
}

// One line of the conversation. Tareekh speaks in large type, without a
// bubble: it is a voice, written down. The person's words sit to the right,
// smaller, like a quote. Only the newest answer is full size.
function Line({
  msg,
  onSay,
  onReplay,
  replayLabel,
  onChoice,
  onConfirm,
  isLatest,
  alone,
}: {
  msg: Msg;
  onSay: (text: string) => void;
  onReplay: () => void;
  replayLabel: string;
  onChoice: (o: { cnr: string; label: string }) => void;
  onConfirm: (yes: boolean) => void;
  isLatest: boolean;
  alone: boolean;
}) {
  if (msg.who === "you") {
    return (
      <p lang={msg.lang} className="enter ml-auto w-fit max-w-[88%] rounded-[1.25rem] rounded-br-md bg-ink px-4 py-2.5 text-[1.02rem] leading-snug text-white">
        {msg.text}
      </p>
    );
  }
  const t = msg.turn;
  const l = ui(msg.lang);
  return (
    <div lang={msg.lang} className="enter">
      <p
        className={cn(
          "text-ink",
          alone
            ? "display text-[1.75rem] sm:text-[2rem]"
            : isLatest
              ? // Short questions read as a headline; long answers stay readable.
                msg.text.length > 110
                ? "text-[1.28rem] leading-[1.55] font-medium"
                : "display text-[1.4rem]"
              : "text-[1.05rem] leading-relaxed text-ink/60",
          msg.error && "text-tareekh",
        )}
      >
        {msg.text}
      </p>
      {msg.error?.requestId && <p className="tnum mt-1 text-xs text-muted-foreground">Ref {msg.error.requestId.slice(0, 8)}</p>}
      {t?.orderText && (
        <details className="mt-2 rounded-xl bg-paper px-3 py-2 text-sm text-muted-foreground">
          <summary className="cursor-pointer py-1 font-semibold text-stamp">{l.photoWords}</summary>
          <p className="mt-1 whitespace-pre-line">{t.orderText}</p>
        </details>
      )}
      {t?.confirm && <p className="tnum mt-1.5 text-sm text-muted-foreground">CNR {displayCnr(t.confirm.cnr)}</p>}
      {t?.confirm && isLatest && (
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => onConfirm(true)} className="press h-14 flex-1 rounded-full bg-stamp px-5 text-lg font-semibold text-white hover:bg-stamp/90">
            {l.yes}
          </button>
          <button type="button" onClick={() => onConfirm(false)} className="press h-14 rounded-full bg-card px-6 text-lg font-semibold text-ink ring-1 ring-border hover:ring-ink/30">
            {l.no}
          </button>
        </div>
      )}
      {t?.options && isLatest && (
        <div className="mt-4 grid gap-2">
          {t.options.map((o, i) => (
            <button key={o.cnr} type="button" onClick={() => onChoice(o)} className="press flex min-h-14 items-center gap-3 rounded-2xl bg-card px-4 text-left font-semibold text-ink ring-1 ring-border hover:ring-stamp/50">
              <span className="tnum grid size-8 shrink-0 place-items-center rounded-full bg-stamp-soft text-stamp">{i + 1}</span>
              {o.label}
            </button>
          ))}
        </div>
      )}
      {t?.kind === "legal_help" && (
        <a href="tel:15100" className="press mt-4 inline-flex h-14 items-center gap-2 rounded-full bg-seal px-6 text-lg font-semibold text-white">
          {l.callNow} <span className="tnum">15100</span>
        </a>
      )}
      {(t || msg.speech) && (isLatest || alone) && (
        <button
          type="button"
          onClick={onReplay}
          className={cn(
            "press mt-3 inline-flex min-h-11 items-center gap-2 rounded-full font-semibold",
            t ? "px-1 text-sm text-muted-foreground hover:text-stamp" : "bg-stamp-soft px-5 text-stamp hover:bg-stamp/10",
          )}
        >
          <Volume2 className={t ? "size-4" : "size-5"} aria-hidden /> {replayLabel}
        </button>
      )}
      {/* On phones the case file follows the answer; on desktop it sits in the side column. */}
      {t?.card && isLatest && (
        <div className="mt-4 lg:hidden">
          <CaseFile key={t.card.cnr + t.card.next?.date} card={t.card} lang={t.lang} onSay={onSay} compact />
        </div>
      )}
    </div>
  );
}

// Before any case is found: sentences to try, a sample court order to read,
// and a blank board showing where the hearing date will appear.
function EmptyCaseFile({ lang, demo, onTry, onSampleOrder }: { lang: Lang; demo: { lang: Lang; text: string }[]; onTry: (d: { lang: Lang; text: string }) => void; onSampleOrder: () => void }) {
  const l = ui(lang);
  // The chosen language's examples first; six in all keeps it short.
  const shown = [...demo.filter((d) => d.lang === lang), ...demo.filter((d) => d.lang !== lang)].slice(0, 6);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="label text-sm text-muted-foreground">{l.tryDemo}</h2>
        <ul className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {shown.map((d, i) => (
            <li key={d.text} className={cn(i >= 4 && "hidden sm:block")}>
              <button
                type="button"
                lang={d.lang}
                onClick={() => onTry(d)}
                className="press group flex h-full min-h-14 w-full items-start gap-3 rounded-2xl bg-card px-4 py-3.5 text-left ring-1 ring-border hover:ring-stamp/40"
              >
                <Mic className="mt-1 size-4 shrink-0 text-stamp" aria-hidden />
                <span className="text-[1.02rem] leading-snug text-ink">“{d.text}”</span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={onSampleOrder}
              className="press group flex h-full min-h-14 w-full items-start gap-3 rounded-2xl bg-card px-4 py-3.5 text-left ring-1 ring-border hover:ring-stamp/40"
            >
              <FileText className="mt-1 size-4 shrink-0 text-stamp" aria-hidden />
              <span className="text-[1.02rem] leading-snug text-ink">{l.sampleOrder}</span>
            </button>
          </li>
        </ul>
      </div>

      {/* The board, blank for now: shows where the hearing date will appear. */}
      <div className="rounded-[1.75rem] bg-card p-1.5 lift">
        <div className="board rounded-[1.4rem] px-6 pt-5 pb-6">
          <p className="text-[0.95rem] font-semibold">{l.nextDate}</p>
          <div className="mt-2 flex items-end gap-4">
            <span aria-hidden className="date-numeral tnum text-[5.25rem] text-ink/20">
              --
            </span>
            <p className="pb-1 text-[1.02rem] leading-snug font-semibold">{l.fileOpensHere}</p>
          </div>
        </div>
        <div className="px-4 pt-4 pb-4">
          <p className="display text-[1.25rem] text-ink">{l.tagline}</p>
          <p className="mt-1.5 max-w-prose text-[1rem] leading-relaxed text-muted-foreground">
            {phrases(lang).help} {l.voiceOnlyHint}
          </p>
        </div>
      </div>
    </div>
  );
}
