"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CHIP_LANGS, LANGS, UI, type Lang, type PhraseLang } from "@/lib/languages";
import type { TurnResult } from "@/lib/conversation";
import type { KeyStatus } from "@/lib/config";
import { browserSpeechSupported, startBrowserSpeech, startRecording, type RecorderHandle } from "./recorder";

type TurnResponse = {
  result: TurnResult;
  audioUrl?: string;
  ttsEngine: "elevenlabs" | "browser";
  transcript?: string;
  sttEngine?: string;
  timings?: Record<string, number>;
  error?: string;
  message?: string;
};

type Phase = "idle" | "listening" | "thinking" | "speaking";

const AUTO_LISTEN = new Set(["confirm", "choose", "advice", "ask_phone", "partial_cnr"]);

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function VoiceApp({ demo }: { demo: { lang: Lang; text: string }[] }) {
  const [lang, setLang] = useState<Lang>("hi");
  const [pinned, setPinned] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [keys, setKeys] = useState<KeyStatus | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [level, setLevel] = useState(0);
  const [turn, setTurn] = useState<TurnResponse | null>(null);
  const [greeting, setGreeting] = useState<{ text: string; audioUrl?: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [browserStt, setBrowserStt] = useState(false);
  const recRef = useRef<RecorderHandle | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const autoListenRef = useRef(true);

  const labels = UI[(CHIP_LANGS as string[]).includes(turn?.result.lang ?? lang) ? ((turn?.result.lang ?? lang) as PhraseLang) : "hi"];
  const serverStt = Boolean(keys?.wispr || keys?.elevenlabs);

  useEffect(() => {
    let id = localStorage.getItem("tareekh.session");
    if (!id) {
      id = newId();
      localStorage.setItem("tareekh.session", id);
    }
    setSessionId(id);
    setBrowserStt(browserSpeechSupported());
    const saved = localStorage.getItem("tareekh.lang");
    if (saved && saved in LANGS) {
      setLang(saved as Lang);
      setPinned(true);
    }
    fetch("/api/status")
      .then((r) => r.json())
      .then((s) => setKeys(s.keys))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    fetch(`/api/greet?lang=${lang}`)
      .then((r) => r.json())
      .then(setGreeting)
      .catch(() => undefined);
  }, [lang]);

  const speak = useCallback(
    (text: string, speakLang: Lang, audioUrl?: string): Promise<void> =>
      new Promise((resolve) => {
        audioRef.current?.pause();
        window.speechSynthesis?.cancel();
        setPhase("speaking");
        const done = () => {
          setPhase("idle");
          resolve();
        };
        if (audioUrl) {
          const a = new Audio(audioUrl);
          audioRef.current = a;
          a.onended = done;
          a.onerror = done;
          a.play().catch(done);
          return;
        }
        if (!("speechSynthesis" in window)) return done();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = LANGS[speakLang].bcp47;
        const voice = window.speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(speakLang));
        if (voice) u.voice = voice;
        u.rate = 0.95;
        u.onend = done;
        u.onerror = done;
        window.speechSynthesis.speak(u);
      }),
    [],
  );

  const send = useCallback(
    async (form: FormData): Promise<TurnResponse | null> => {
      form.set("sessionId", sessionId);
      if (pinned) form.set("lang", lang);
      setPhase("thinking");
      setNotice("");
      try {
        const res = await fetch("/api/turn", { method: "POST", body: form });
        const data = (await res.json()) as TurnResponse;
        if (!res.ok || !data.result) {
          setPhase("idle");
          setNotice(data.message ?? data.error ?? "Something went wrong");
          return null;
        }
        setTurn(data);
        await speak(data.result.text, data.result.lang, data.audioUrl);
        return data;
      } catch {
        setPhase("idle");
        setNotice("Network error");
        return null;
      }
    },
    [sessionId, pinned, lang, speak],
  );

  const listen = useCallback(async () => {
    if (phase === "listening") {
      recRef.current?.stop();
      return;
    }
    audioRef.current?.pause();
    window.speechSynthesis?.cancel();
    setNotice("");
    let data: TurnResponse | null = null;
    try {
      if (serverStt) {
        const handle = await startRecording({ onLevel: setLevel });
        recRef.current = handle;
        setPhase("listening");
        const rec = await handle.promise;
        setLevel(0);
        const form = new FormData();
        if (!rec.heardSpeech) form.set("text", "");
        else form.set("audio", rec.wav, "speech.wav");
        data = await send(form);
      } else if (browserStt) {
        const handle = startBrowserSpeech(LANGS[turn?.result.lang ?? lang].bcp47);
        recRef.current = handle;
        setPhase("listening");
        const rec = await handle.promise;
        const form = new FormData();
        form.set("text", rec.text);
        form.set("source", "browser");
        data = await send(form);
      } else {
        setNotice("Speech key not set, and this browser has no speech recognition. Try a demo line below.");
        return;
      }
    } catch (err) {
      setPhase("idle");
      setLevel(0);
      setNotice((err as Error).name === "NotAllowedError" ? "Microphone permission is needed." : "Could not use the microphone.");
      return;
    }
    // Hands-free: when Tareekh asks a question, listen for the answer.
    if (data && autoListenRef.current && AUTO_LISTEN.has(data.result.kind)) {
      setTimeout(() => document.getElementById("mic")?.click(), 250);
    }
  }, [phase, serverStt, browserStt, send, lang, turn]);

  const act = useCallback(
    async (action: string, choice?: string) => {
      const form = new FormData();
      form.set("action", action);
      if (choice) form.set("choice", choice);
      const data = await send(form);
      if (data && autoListenRef.current && AUTO_LISTEN.has(data.result.kind)) {
        setTimeout(() => document.getElementById("mic")?.click(), 250);
      }
    },
    [send],
  );

  const sendDemo = useCallback(
    async (text: string) => {
      const form = new FormData();
      form.set("text", text);
      form.set("source", "demo");
      await send(form);
    },
    [send],
  );

  const onPhoto = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      const form = new FormData();
      form.set("image", file, file.name);
      await send(form);
      if (fileRef.current) fileRef.current.value = "";
    },
    [send],
  );

  const chooseLang = (l: Lang) => {
    setLang(l);
    setPinned(true);
    localStorage.setItem("tareekh.lang", l);
    setTurn(null);
  };

  const r = turn?.result;
  const micLabel = phase === "listening" ? labels.listening : phase === "thinking" ? labels.thinking : labels.tapToSpeak;

  return (
    <main className="app">
      <header className="top">
        <div className="brand">
          <span className="logo" aria-hidden>
            ⚖
          </span>
          <span>Tareekh</span>
          <span className="brand-sub">तारीख़</span>
        </div>
        <Link href="/dashboard" className="nav-link">
          {labels.myCases} →
        </Link>
      </header>

      <div className="chips" role="group" aria-label="Language">
        {CHIP_LANGS.map((l) => (
          <button key={l} className={`chip ${pinned && lang === l ? "chip-on" : ""}`} onClick={() => chooseLang(l)} lang={l}>
            {LANGS[l].native}
          </button>
        ))}
        {pinned && (
          <button
            className="chip chip-ghost"
            onClick={() => {
              setPinned(false);
              localStorage.removeItem("tareekh.lang");
            }}
            title="Detect my language automatically"
          >
            Auto
          </button>
        )}
      </div>

      <section className="stage">
        {!r && greeting && (
          <button className="bubble bubble-bot" onClick={() => speak(greeting.text, lang, greeting.audioUrl)} lang={lang}>
            <span className="speaker" aria-hidden>
              🔊
            </span>
            {greeting.text}
          </button>
        )}

        {turn?.transcript !== undefined && turn.transcript !== "" && (
          <div className="bubble bubble-user">
            <span className="muted">{labels.youSaid}:</span> “{turn.transcript}”
          </div>
        )}

        {r && !r.answer && (
          <div className="bubble bubble-bot" lang={r.lang}>
            {r.text}
          </div>
        )}

        {r?.kind === "confirm" && (
          <div className="yesno">
            <button className="big-btn yes" onClick={() => act("yes")} aria-label={labels.yes}>
              ✓ <span>{labels.yes}</span>
            </button>
            <button className="big-btn no" onClick={() => act("no")} aria-label={labels.no}>
              ✗ <span>{labels.no}</span>
            </button>
          </div>
        )}

        {r?.kind === "advice" && (
          <div className="yesno">
            <button className="big-btn yes" onClick={() => act("legal_help")}>
              ✓ <span>{labels.yes}</span>
            </button>
            <button className="big-btn no" onClick={() => act("no")}>
              ✗ <span>{labels.no}</span>
            </button>
          </div>
        )}

        {r?.kind === "choose" && r.options && (
          <div className="options">
            {r.options.map((o) => (
              <button key={o.cnr} className="big-btn option" onClick={() => act("choose", o.cnr)}>
                {o.label}
              </button>
            ))}
          </div>
        )}

        {r?.kind === "legal_help" && (
          <div className="help">
            <a className="big-btn call" href="tel:15100">
              📞 15100
            </a>
            <a className="big-btn option" href="https://www.tele-law.in/" target="_blank" rel="noreferrer">
              Tele-Law ↗
            </a>
          </div>
        )}

        {r?.answer && (
          <article className="answer" lang={r.lang}>
            <div className="answer-top">
              <div>
                <div className="muted small">{labels.nextDate}</div>
                <div className="date">{r.answer.nextDateLabel ?? "—"}</div>
              </div>
              {r.answer.sampleData && <span className="badge">{labels.sampleData}</span>}
            </div>
            <div className="case-title">{r.answer.title}</div>
            <div className="muted small">
              {r.answer.court} · {r.answer.caseType}
            </div>
            <p className="summary">{r.answer.summary}</p>
            {r.answer.outdated && <p className="warn small">⚠ eCourts unavailable, stored copy shown.</p>}
            <div className="actions">
              <button className="act" onClick={() => speak(r.text, r.lang, turn?.audioUrl)}>
                🔁 <span>{labels.replay}</span>
              </button>
              <button className="act" onClick={() => act("remind")}>
                ⏰ <span>{labels.remind}</span>
              </button>
              <button className="act" onClick={() => act("legal_help")}>
                🤝 <span>{labels.legalHelp}</span>
              </button>
            </div>
            <p className="muted small check">{r.answer.needsCheck}</p>
            {r.answer.latestOrder && (
              <details className="order">
                <summary>
                  {labels.source}: eCourts · CNR {r.answer.cnr}
                </summary>
                <p className="small" lang="en">
                  <strong>{r.answer.latestOrder.date}:</strong> {r.answer.latestOrder.text}
                </p>
              </details>
            )}
          </article>
        )}

        {r?.kind === "reminder_set" && r.reminder && (
          <p className="muted small">
            ⏰ {new Date(r.reminder.sendAt).toLocaleString(LANGS[r.lang].bcp47, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
          </p>
        )}
      </section>

      <div className="mic-wrap">
        <button
          id="mic"
          className={`mic mic-${phase}`}
          onClick={listen}
          disabled={phase === "thinking" || !sessionId}
          aria-label={micLabel}
          style={{ ["--level" as string]: level }}
        >
          <svg viewBox="0 0 24 24" width="64" height="64" aria-hidden>
            <path
              fill="currentColor"
              d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 1 0-7 0v6A3.5 3.5 0 0 0 12 15Zm6-3.5a.9.9 0 1 1 1.8 0A7.8 7.8 0 0 1 12.9 19.2V22h-1.8v-2.8A7.8 7.8 0 0 1 4.2 11.5a.9.9 0 1 1 1.8 0 6 6 0 0 0 12 0Z"
            />
          </svg>
        </button>
        <div className="mic-label" aria-live="polite">
          {micLabel}
        </div>
        <button className="photo-btn" onClick={() => fileRef.current?.click()} disabled={phase === "thinking"}>
          📷 {labels.photo}
        </button>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
        {r && (
          <button className="link-btn" onClick={() => act("reset")}>
            ↺ {labels.newQuestion}
          </button>
        )}
        {notice && <p className="warn small">{notice}</p>}
      </div>

      <section className="demo">
        <div className="muted small">{labels.tryDemo}:</div>
        <div className="demo-list">
          {demo.map((d) => (
            <button key={d.text} className="demo-chip" onClick={() => sendDemo(d.text)} disabled={phase === "thinking"} lang={d.lang}>
              ▶ “{d.text}”
            </button>
          ))}
        </div>
      </section>

      <footer className="status small">
        <StatusPill ok={keys?.wispr} label="Wispr Flow (speech-to-text)" fallback={browserStt ? "browser speech" : undefined} />
        <StatusPill ok={keys?.elevenlabs} label="ElevenLabs (voice)" fallback="browser voice" />
        <StatusPill ok={keys?.anthropic} label="Claude (understanding)" fallback="rules" />
        <StatusPill ok={keys?.twilio} label="Twilio (WhatsApp, calls)" />
        <StatusPill ok={keys?.ecourtsLive} label="eCourts live" fallback="sample data" />
        {turn?.timings?.totalMs !== undefined && <span className="muted">⏱ {(turn.timings.totalMs / 1000).toFixed(1)} s</span>}
      </footer>
    </main>
  );
}

function StatusPill({ ok, label, fallback }: { ok?: boolean; label: string; fallback?: string }) {
  return (
    <span className={`pill ${ok ? "pill-ok" : "pill-off"}`}>
      {ok ? "●" : "○"} {label}
      {!ok && <em> · key not set{fallback ? ` → ${fallback}` : ""}</em>}
    </span>
  );
}
