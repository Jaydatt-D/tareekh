"use client";

// The litigant app. One big mic; everything else is optional.
//
//   tap mic → speak → Tareekh reads back what it understood → "haan" →
//   the answer is spoken and shown as a case file (calendar leaf, journey,
//   last/next) → follow-up questions by voice or by tapping a chip.
//
// Listening uses the server's speech-to-text when a key is set (recorded
// 16 kHz WAV), the browser's own recognition when it is not, and typing or
// sample sentences when neither is available. When a reply asks a question
// and the person was speaking, the mic re-opens by itself: no reading needed.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Keyboard, Mic, Send, Square, Volume2, VolumeX, WifiOff } from "lucide-react";
import type { TurnResult } from "@/services/turn-service";
import type { Lang, PhraseLang } from "@/core/domain/types";
import { displayCnr } from "@/core/cnr/cnr";
import { LANGS } from "@/core/i18n/languages";
import { phrases } from "@/core/i18n/phrases";
import { ui } from "@/core/i18n/ui";
import { CaseFile } from "@/components/app/case-file";
import { browserRecognize, browserSpeechSupported, MicDeniedError, micSupported, recordUtterance, speak, stopSpeaking, type ListenHandle } from "@/components/app/voice-io";
import { rememberCase } from "@/components/app/recent-cases";
import { shrinkPhoto } from "@/components/app/shrink-photo";
import { cn } from "@/lib/utils";

type Msg = { id: number; who: "tareekh" | "you"; text: string; lang: Lang; turn?: TurnResult; speech?: TurnResult["speech"]; error?: { code: string; requestId?: string } };
type Phase = "idle" | "listening" | "thinking" | "speaking";
type Capabilities = { serverStt: boolean; serverTts: boolean };

const CHIP_LANGS: PhraseLang[] = ["hi", "en", "bn", "mr", "ta", "te", "kn", "ml", "gu", "pa"];

function sessionId(): string {
  const key = "tareekh.session";
  let id = localStorage.getItem(key);
  if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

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

  const sid = useRef<string>("");
  const listen = useRef<ListenHandle | null>(null);
  const nextId = useRef(1);
  const usedVoice = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const greeted = useRef(false);
  // Set when a tap (button, chip) answers while the mic is open: the open
  // recording is then dropped instead of being sent as an extra turn.
  const superseded = useRef(false);
  const startListeningRef = useRef<(auto?: boolean) => void>(() => undefined);

  const l = ui(lang);
  const latest = useMemo(() => [...messages].reverse().find((m) => m.turn)?.turn, [messages]);
  const caseTurn = useMemo(() => [...messages].reverse().find((m) => m.turn?.card)?.turn, [messages]);

  const push = useCallback((m: Omit<Msg, "id">) => setMessages((prev) => [...prev, { ...m, id: nextId.current++ }]), []);

  // First load: session, language preference, capabilities, greeting.
  useEffect(() => {
    sid.current = sessionId();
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
  }, [capabilities.serverStt, push]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, partial]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const say = useCallback(
    async (turn: Pick<TurnResult, "speech" | "text" | "lang">) => {
      if (muted) return;
      setPhase("speaking");
      await speak({ url: turn.speech.url, text: turn.text, bcp47: LANGS[turn.lang].bcp47 });
      setPhase((p) => (p === "speaking" ? "idle" : p));
    },
    [muted],
  );

  const send = useCallback(
    async (input: { text?: string; audio?: Blob; image?: File; action?: string; choice?: string; source?: string }, shown?: string) => {
      if (!navigator.onLine) {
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
          // Never leave someone on "thinking": reading a photo takes longest.
          signal: AbortSignal.timeout(input.image ? 45_000 : 25_000),
        });
        const body = await res.json();
        if (!res.ok) {
          const code = body?.error?.code ?? "INTERNAL";
          const text = code === "RATE_LIMITED" ? phrases(lang).rateLimited : code === "PAYLOAD_TOO_LARGE" ? body.error.message : phrases(lang).error;
          push({ who: "tareekh", text, lang, error: { code, requestId: body?.error?.requestId } });
          setPhase("idle");
          return;
        }
        const turn = body as TurnResult;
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
        push({ who: "tareekh", text: phrases(lang).error, lang, error: { code: "NETWORK" } });
        setPhase("idle");
      }
    },
    // startListening is defined below and stable enough for this use.
     
    [l.offline, lang, pinned, push, say, canListen],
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

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 pb-44 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:pb-10">
      {/* Conversation column */}
      <section className={cn("flex min-w-0 flex-col lg:sticky lg:top-20 lg:h-[calc(100dvh-7rem)] lg:min-h-[38dvh]", messages.length > 1 && "min-h-[38dvh]")} aria-label="Conversation">
        <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,black_82%,transparent)] [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0 lg:[mask-image:none]" role="radiogroup" aria-label="Language">
          <LangChip active={!pinned} onClick={() => pickLang(null)}>
            Auto
          </LangChip>
          {CHIP_LANGS.map((code) => (
            <LangChip key={code} active={pinned === code} onClick={() => pickLang(code)} lang={code}>
              {LANGS[code].native}
            </LangChip>
          ))}
        </div>

        <div ref={scroller} className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
          {messages.map((m) => (
            <Bubble key={m.id} msg={m} onSay={(text) => send({ text, source: "sample" }, text)} onReplay={() => { const t = m.turn ?? (m.speech && { speech: m.speech, text: m.text, lang: m.lang }); if (t) void say(t); }} replayLabel={m.turn ? ui(m.lang).replay : ui(m.lang).listen} onChoice={(o) => send({ action: "choose", choice: o.cnr }, o.label)} onConfirm={(yes) => send({ action: yes ? "yes" : "no" }, yes ? ui(m.lang).yes : ui(m.lang).no)} isLatest={m.turn === latest} />
          ))}
          {phase === "listening" && partial && <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-stamp/10 px-4 py-2.5 text-[1.05rem] text-ink/70 italic">{partial}</div>}
          {busy && (
            <div className="flex items-center gap-1 px-2 py-2 text-stamp" aria-label={l.thinking}>
              <span className="think-dot size-2 rounded-full bg-current" />
              <span className="think-dot size-2 rounded-full bg-current" />
              <span className="think-dot size-2 rounded-full bg-current" />
              <span className="ml-2 text-sm text-muted-foreground">{l.thinking}</span>
            </div>
          )}
        </div>

        {latest?.followUps && (phase === "idle" || phase === "speaking") && (
          <div className="mt-3 flex flex-wrap gap-2">
            {latest.followUps.slice(0, 3).map((f) => (
              <button key={f.key} type="button" onClick={() => send({ text: f.say, source: "sample" }, f.label)} className="min-h-11 rounded-full border bg-white px-4 py-2 text-[0.95rem] font-medium text-ink hover:border-stamp/50 hover:text-stamp">
                {f.label}
              </button>
            ))}
          </div>
        )}

        {notice && (
          <p className="mt-3 rounded-lg bg-amber-soft px-3 py-2 text-sm text-amber" role="status">
            {notice}
          </p>
        )}
        {!online && (
          <p className="mt-3 flex items-center gap-2 rounded-lg bg-tareekh/10 px-3 py-2 text-sm text-tareekh" role="alert">
            <WifiOff className="size-4" aria-hidden /> {l.offline}
          </p>
        )}

        {/* Mic dock: fixed to the bottom on phones, inline on desktop. */}
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-paper/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] backdrop-blur lg:static lg:mt-4 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
          {typing && (
            <form onSubmit={submitTyped} className="mx-auto mb-3 flex max-w-md gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={l.typePlaceholder}
                aria-label={l.typeInstead}
                className="h-12 min-w-0 flex-1 rounded-full border bg-white px-4 text-base outline-none focus:border-stamp"
                maxLength={500}
              />
              <button type="submit" disabled={!draft.trim() || busy} className="grid size-12 place-items-center rounded-full bg-ink text-white disabled:opacity-40" aria-label={l.send}>
                <Send className="size-5" aria-hidden />
              </button>
            </form>
          )}
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <div className="flex w-28 gap-1">
              <IconButton label={l.photo} caption={l.photoShort} onClick={() => fileInput.current?.click()} disabled={busy}>
                <Camera className="size-5" />
              </IconButton>
              <IconButton label={l.typeInstead} caption={l.typeShort} onClick={() => setTyping((t) => !t)} pressed={typing}>
                <Keyboard className="size-5" />
              </IconButton>
            </div>
            <MicButton phase={phase} level={level} onClick={() => startListening()} disabled={busy} labels={l} />
            <div className="flex w-28 justify-end">
              <IconButton
                label={muted ? l.speakerOff : l.replay}
                onClick={() => {
                  if (!muted) stopSpeaking();
                  setMuted((m) => !m);
                }}
                pressed={muted}
              >
                {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
              </IconButton>
            </div>
          </div>
          <p className="mt-2 text-center text-sm font-medium text-muted-foreground" aria-live="polite">
            {phase === "listening" ? l.listening : phase === "speaking" ? l.speaking : phase === "thinking" ? l.thinking : l.tapToSpeak}
          </p>
          <input ref={fileInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
        </div>
      </section>

      {/* Case file column */}
      <section aria-label="Case file" className={cn("min-w-0", caseTurn?.card && "hidden lg:block")}>
        {caseTurn?.card ? (
          <CaseFile card={caseTurn.card} lang={caseTurn.lang} onSay={(text) => send({ text, source: "sample" }, text)} />
        ) : (
          <EmptyCaseFile lang={lang} demo={demo} onTry={(d) => {
            usedVoice.current = false;
            send({ text: d.text, source: "sample" }, d.text);
          }} />
        )}
      </section>
    </div>
  );
}

function LangChip({ active, onClick, children, lang }: { active: boolean; onClick: () => void; children: React.ReactNode; lang?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      lang={lang}
      onClick={onClick}
      className={cn("h-11 shrink-0 rounded-full border px-4 text-[0.95rem] font-medium transition-colors lg:h-9 lg:px-3.5 lg:text-sm", active ? "border-ink bg-ink text-white" : "bg-white text-ink hover:border-ink/40")}
    >
      {children}
    </button>
  );
}

function IconButton({ label, caption, onClick, children, pressed, disabled }: { label: string; caption?: string; onClick: () => void; children: React.ReactNode; pressed?: boolean; disabled?: boolean }) {
  if (caption) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        title={label}
        aria-pressed={pressed}
        className={cn("flex min-h-14 w-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-xl text-ink transition-colors hover:bg-ink/5 disabled:opacity-40", pressed && "bg-ink/10")}
      >
        {children}
        <span aria-hidden className="max-w-full truncate text-[0.72rem] leading-tight font-medium text-ink/70">{caption}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cn("grid size-11 place-items-center rounded-full text-ink transition-colors hover:bg-ink/5 disabled:opacity-40", pressed && "bg-ink/10")}
    >
      {children}
    </button>
  );
}

function MicButton({ phase, level, onClick, disabled, labels }: { phase: Phase; level: number; onClick: () => void; disabled: boolean; labels: ReturnType<typeof ui> }) {
  const listening = phase === "listening";
  return (
    <div className="relative grid size-24 place-items-center">
      <span aria-hidden className="mic-level absolute inset-0 rounded-full bg-stamp/15" style={{ transform: `scale(${listening ? 1 + level * 0.55 : 0.85})`, opacity: listening ? 1 : 0 }} />
      <span aria-hidden className="absolute inset-1 rounded-full border-2 border-dashed border-stamp/35" />
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={listening ? labels.stop : labels.tapToSpeak}
        className={cn(
          "relative grid size-[4.75rem] place-items-center rounded-full text-white shadow-[0_8px_20px_-8px_rgba(45,67,163,0.7)] transition-transform active:scale-95 disabled:opacity-50",
          listening ? "bg-tareekh" : "bg-stamp hover:bg-stamp/90",
        )}
      >
        {listening ? <Square className="size-7 fill-current" /> : <Mic className="size-9" />}
      </button>
    </div>
  );
}

function Bubble({
  msg,
  onSay,
  onReplay,
  replayLabel,
  onChoice,
  onConfirm,
  isLatest,
}: {
  msg: Msg;
  onSay: (text: string) => void;
  onReplay: () => void;
  replayLabel: string;
  onChoice: (o: { cnr: string; label: string }) => void;
  onConfirm: (yes: boolean) => void;
  isLatest: boolean;
}) {
  if (msg.who === "you") {
    return (
      <div lang={msg.lang} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-ink px-4 py-2.5 text-[1.05rem] text-white">
        {msg.text}
      </div>
    );
  }
  const t = msg.turn;
  const l = ui(msg.lang);
  return (
    <div lang={msg.lang} className={cn(t?.card && isLatest ? "max-w-full lg:max-w-[92%]" : "max-w-[92%]")}>
      <div className={cn("rounded-2xl rounded-bl-sm border bg-white px-4 py-3", msg.error && "border-tareekh/30 bg-tareekh/5")}>
        <p className="text-[1.08rem] leading-relaxed text-ink">{msg.text}</p>
        {msg.error?.requestId && <p className="tnum mt-1 text-xs text-muted-foreground">Ref {msg.error.requestId.slice(0, 8)}</p>}
        {t?.confirm && (
          <p className="tnum mt-1.5 text-sm text-muted-foreground">CNR {displayCnr(t.confirm.cnr)}</p>
        )}
        {t?.confirm && isLatest && (
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => onConfirm(true)} className="h-11 flex-1 rounded-full bg-seal px-4 font-semibold text-white hover:bg-seal/90">
              {l.yes}
            </button>
            <button type="button" onClick={() => onConfirm(false)} className="h-11 rounded-full border bg-white px-5 font-semibold text-ink hover:bg-muted">
              {l.no}
            </button>
          </div>
        )}
        {t?.options && isLatest && (
          <div className="mt-3 flex flex-wrap gap-2">
            {t.options.map((o, i) => (
              <button key={o.cnr} type="button" onClick={() => onChoice(o)} className="h-11 rounded-full border-2 border-stamp/30 bg-white px-4 font-semibold text-stamp hover:bg-stamp-soft">
                <span className="tnum mr-1.5 text-stamp/60">{i + 1}</span>
                {o.label}
              </button>
            ))}
          </div>
        )}
        {t?.kind === "legal_help" && (
          <a href="tel:15100" className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-seal px-4 font-semibold text-white">
            {l.callNow} <span className="tnum">15100</span>
          </a>
        )}
      </div>
      {t ? (
        <button type="button" onClick={onReplay} className="ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm text-muted-foreground hover:text-stamp">
          <Volume2 className="size-4" aria-hidden /> {replayLabel}
        </button>
      ) : msg.speech ? (
        <button type="button" onClick={onReplay} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-stamp/30 bg-stamp-soft px-4 font-semibold text-stamp hover:bg-stamp/10">
          <Volume2 className="size-5" aria-hidden /> {replayLabel}
        </button>
      ) : null}
      {/* On phones the case file follows the answer; on desktop it sits in the side panel. */}
      {t?.card && isLatest && (
        <div className="mt-3 lg:hidden">
          <CaseFile card={t.card} lang={t.lang} onSay={onSay} compact />
        </div>
      )}
    </div>
  );
}

function EmptyCaseFile({ lang, demo, onTry }: { lang: Lang; demo: { lang: Lang; text: string }[]; onTry: (d: { lang: Lang; text: string }) => void }) {
  const l = ui(lang);
  // The chosen language's examples first; six in all keeps the card short.
  const shown = [...demo.filter((d) => d.lang === lang), ...demo.filter((d) => d.lang !== lang)].slice(0, 6);
  return (
    <div className="ruled flex flex-col rounded-xl border border-dashed bg-white/60 p-5 sm:p-8">
      <h2 className="text-2xl leading-snug font-semibold text-balance sm:text-3xl">{l.tagline}</h2>
      <div className="order-last mt-5 sm:order-none sm:mt-2">
        <p className="max-w-prose text-lg text-ink/75">{phrases(lang).help}</p>
        <p className="mt-1 text-base text-muted-foreground">{l.voiceOnlyHint}</p>
      </div>
      <h3 className="mt-4 text-sm font-semibold text-muted-foreground sm:mt-6">{l.tryDemo}</h3>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        {shown.map((d, i) => (
          <li key={d.text} className={cn(i >= 4 && "hidden sm:block")}>
            <button
              type="button"
              lang={d.lang}
              onClick={() => onTry(d)}
              className="group flex h-full min-h-14 w-full items-start gap-3 rounded-lg border bg-white px-4 py-3 text-left hover:border-stamp/50"
            >
              <Mic className="mt-1 size-4 shrink-0 text-stamp/60 group-hover:text-stamp" aria-hidden />
              <span className="text-[0.98rem] leading-snug text-ink">“{d.text}”</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
