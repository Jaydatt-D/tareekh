"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BellRing,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderOpen,
  HandHeart,
  Info,
  Landmark,
  Loader2,
  Mic,
  Phone,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ServiceStatus } from "@/components/voice/service-status";
import { SiteHeader } from "@/components/layout/site-header";
import { cn } from "@/lib/utils";
import { CHIP_LANGS, LANGS, UI, type Lang, type PhraseLang } from "@/lib/i18n/languages";
import type { TurnResult } from "@/server/conversation/conversation";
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
  const busy = phase === "thinking";
  const micLabel = phase === "listening" ? labels.listening : busy ? labels.thinking : labels.tapToSpeak;
  const days = r?.answer?.nextDate ? daysUntil(r.answer.nextDate) : undefined;
  // After an answer the card below says it all; keep the chat only if there is a transcript to show.
  const showChat = busy || !r?.answer || Boolean(turn?.transcript);

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader>
        <ServiceStatus keys={keys} browserStt={browserStt} lastMs={turn?.timings?.totalMs} />
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <Link href="/dashboard">
            <FolderOpen data-icon="inline-start" aria-hidden />
            <span className="hidden sm:inline">{labels.myCases}</span>
          </Link>
        </Button>
      </SiteHeader>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pt-6 pb-10">
        {/* Language */}
        <div className="flex flex-col items-center gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={1}
            value={pinned ? lang : "auto"}
            onValueChange={(v) => {
              if (!v) return;
              if (v === "auto") {
                setPinned(false);
                localStorage.removeItem("tareekh.lang");
              } else chooseLang(v as Lang);
            }}
            className="flex-wrap justify-center"
            aria-label="Language"
          >
            <ToggleGroupItem
              value="auto"
              className="gap-1 rounded-full bg-card/70 px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
              title="Detect my language automatically"
            >
              <Sparkles aria-hidden /> Auto
            </ToggleGroupItem>
            {CHIP_LANGS.map((l) => (
              <ToggleGroupItem
                key={l}
                value={l}
                lang={l}
                className="rounded-full bg-card/70 px-3.5 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
              >
                {LANGS[l].native}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        {/* Conversation */}
        {showChat && (
        <Card className="gap-0 overflow-hidden py-0 shadow-sm">
          <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
            {!r && !busy && greeting && (
              <BotBubble lang={lang}>
                <span>{greeting.text}</span>
                <IconTip label={labels.replay}>
                  <Button variant="ghost" size="icon-sm" className="-my-1 -mr-1 shrink-0" onClick={() => speak(greeting.text, lang, greeting.audioUrl)}>
                    <Volume2 aria-hidden />
                  </Button>
                </IconTip>
              </BotBubble>
            )}
            {!r && !busy && !greeting && (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-3/5" />
              </div>
            )}

            {turn?.transcript && (
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[0.95rem] text-primary-foreground shadow-sm">
                  <span className="sr-only">{labels.youSaid}: </span>“{turn.transcript}”
                </div>
              </div>
            )}

            {busy && (
              <BotBubble>
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> {labels.thinking}
                </span>
              </BotBubble>
            )}

            {r && !busy && !r.answer && <BotBubble lang={r.lang}>{r.text}</BotBubble>}

            {!busy && (r?.kind === "confirm" || r?.kind === "advice") && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <Button
                  size="lg"
                  className="h-14 rounded-xl bg-success text-base text-white hover:bg-success/90"
                  onClick={() => act(r.kind === "advice" ? "legal_help" : "yes")}
                >
                  <Check data-icon="inline-start" className="size-5" aria-hidden /> {labels.yes}
                </Button>
                <Button size="lg" variant="outline" className="h-14 rounded-xl text-base" onClick={() => act("no")}>
                  <X data-icon="inline-start" className="size-5" aria-hidden /> {labels.no}
                </Button>
              </div>
            )}

            {!busy && r?.kind === "choose" && r.options && (
              <div className="flex flex-col gap-2 pt-1">
                {r.options.map((o, i) => (
                  <Button
                    key={o.cnr}
                    variant="outline"
                    size="lg"
                    className="h-auto justify-between rounded-xl px-4 py-3 text-left text-base"
                    onClick={() => act("choose", o.cnr)}
                  >
                    <span className="flex items-center gap-3">
                      <span className="grid size-7 place-items-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">{i + 1}</span>
                      {o.label}
                    </span>
                    <ChevronRight className="text-muted-foreground" aria-hidden />
                  </Button>
                ))}
              </div>
            )}

            {!busy && r?.kind === "legal_help" && (
              <div className="grid gap-2 pt-1 sm:grid-cols-2">
                <Button asChild size="lg" className="h-14 rounded-xl text-base">
                  <a href="tel:15100">
                    <Phone data-icon="inline-start" aria-hidden /> Call 15100
                  </a>
                </Button>
                <Button asChild size="lg" variant="outline" className="h-14 rounded-xl text-base">
                  <a href="https://www.tele-law.in/" target="_blank" rel="noreferrer">
                    Tele-Law <ExternalLink data-icon="inline-end" aria-hidden />
                  </a>
                </Button>
              </div>
            )}

            {!busy && r?.kind === "reminder_set" && r.reminder && (
              <div className="flex items-center gap-2 rounded-xl bg-success/10 px-3 py-2.5 text-sm text-success">
                <BellRing className="size-4" aria-hidden />
                {new Date(r.reminder.sendAt).toLocaleString(LANGS[r.lang].bcp47, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
              </div>
            )}
          </CardContent>
        </Card>
        )}

        {/* Answer */}
        {r?.answer && !busy && (
          <Card className="gap-0 overflow-hidden py-0 shadow-md" lang={r.lang}>
            <div className="flex items-center justify-between gap-4 bg-gradient-to-br from-primary to-primary/85 px-5 py-5 text-primary-foreground">
              <div className="flex items-center gap-4">
                <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/20">
                  <CalendarDays className="size-7" aria-hidden />
                </div>
                <div>
                  <div className="text-xs font-medium tracking-wide uppercase opacity-80">{labels.nextDate}</div>
                  <div className="text-2xl font-semibold tracking-tight sm:text-3xl">{r.answer.nextDateLabel ?? "—"}</div>
                </div>
              </div>
              {days !== undefined && days >= 0 && (
                <Badge className="shrink-0 rounded-full bg-saffron px-3 py-1 text-sm font-semibold text-[oklch(0.22_0.02_40)]" lang="en">
                  {days === 0 ? "Today" : days === 1 ? "Tomorrow" : `in ${days} days`}
                </Badge>
              )}
            </div>
            <CardHeader className="gap-1.5 px-5 pt-5">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-lg">{r.answer.title}</CardTitle>
                {r.answer.sampleData && (
                  <Badge variant="secondary" className="rounded-full">
                    {labels.sampleData}
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Landmark className="size-3.5" aria-hidden /> {r.answer.court}
                </span>
                <span className="flex items-center gap-1.5">
                  <FileText className="size-3.5" aria-hidden /> {r.answer.caseType}
                </span>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 px-5 pt-4 pb-5">
              <p className="text-[1.05rem] leading-relaxed">{r.answer.summary}</p>
              {r.answer.outdated && (
                <Alert>
                  <AlertCircle aria-hidden />
                  <AlertTitle lang="en">eCourts unavailable</AlertTitle>
                  <AlertDescription lang="en">Showing the last stored copy of this case.</AlertDescription>
                </Alert>
              )}
              <div className="grid grid-cols-3 gap-2">
                <ActionButton icon={<Volume2 aria-hidden />} label={labels.replay} onClick={() => speak(r.text, r.lang, turn?.audioUrl)} />
                <ActionButton icon={<BellRing aria-hidden />} label={labels.remind} onClick={() => act("remind")} primary />
                <ActionButton icon={<HandHeart aria-hidden />} label={labels.legalHelp} onClick={() => act("legal_help")} />
              </div>
              <p className="flex gap-2 text-sm text-muted-foreground">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                {r.answer.needsCheck}
              </p>
              {r.answer.latestOrder && (
                <Accordion type="single" collapsible className="rounded-xl border px-3">
                  <AccordionItem value="order" className="border-0">
                    <AccordionTrigger className="py-3 text-sm">
                      {labels.source}: eCourts · CNR {r.answer.cnr}
                    </AccordionTrigger>
                    <AccordionContent className="text-sm text-muted-foreground" lang="en">
                      <span className="font-medium text-foreground">{r.answer.latestOrder.date}:</span> {r.answer.latestOrder.text}
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              )}
            </CardContent>
          </Card>
        )}

        {/* Mic */}
        <div className="flex flex-col items-center gap-3 pt-2">
          <div className="relative grid size-40 place-items-center">
            {phase === "listening" && (
              <>
                <span className="mic-ring absolute inset-6 rounded-full bg-destructive/25" />
                <span className="mic-ring mic-ring-2 absolute inset-6 rounded-full bg-destructive/20" />
                <span className="mic-ring mic-ring-3 absolute inset-6 rounded-full bg-destructive/15" />
              </>
            )}
            {phase === "idle" && <span className="absolute inset-4 rounded-full bg-saffron/25 blur-xl" />}
            <button
              id="mic"
              type="button"
              onClick={listen}
              disabled={busy || !sessionId}
              aria-label={micLabel}
              style={phase === "listening" ? { transform: `scale(${1 + Math.min(level, 1) * 0.12})` } : undefined}
              className={cn(
                "relative grid size-28 place-items-center rounded-full text-primary-foreground shadow-xl transition-[transform,background-color] duration-150 outline-none focus-visible:ring-4 focus-visible:ring-ring/50 disabled:opacity-70",
                phase === "listening" ? "bg-destructive text-white shadow-destructive/30" : "bg-primary shadow-primary/30 hover:scale-105 active:scale-95",
                phase === "idle" && "mic-breathe",
              )}
            >
              {phase === "listening" ? (
                <Square className="size-9 fill-current" aria-hidden />
              ) : busy ? (
                <Loader2 className="size-11 animate-spin" aria-hidden />
              ) : phase === "speaking" ? (
                <span className="flex h-10 items-end gap-1" aria-hidden>
                  {[0, 0.15, 0.3, 0.45, 0.6].map((d) => (
                    <span key={d} className="eq-bar h-full w-1.5 rounded-full bg-current" style={{ animationDelay: `${d}s` }} />
                  ))}
                </span>
              ) : (
                <Mic className="size-12" aria-hidden />
              )}
            </button>
          </div>
          <p className="min-h-6 text-center text-base font-medium" aria-live="polite">
            {micLabel}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="outline" className="rounded-full bg-card/70" onClick={() => fileRef.current?.click()} disabled={busy}>
              <Camera data-icon="inline-start" aria-hidden /> {labels.photo}
            </Button>
            {r && (
              <Button variant="ghost" className="rounded-full" onClick={() => act("reset")} disabled={busy}>
                <RotateCcw data-icon="inline-start" aria-hidden /> {labels.newQuestion}
              </Button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
          {notice && (
            <Alert variant="destructive" className="mt-1">
              <AlertCircle aria-hidden />
              <AlertDescription>{notice}</AlertDescription>
            </Alert>
          )}
        </div>

        {/* Demo lines */}
        <section className="mt-2 flex flex-col gap-3">
          <h2 className="text-center text-sm font-medium text-muted-foreground">{labels.tryDemo}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {demo.map((d) => (
              <button
                key={d.text}
                type="button"
                onClick={() => sendDemo(d.text)}
                disabled={busy}
                lang={d.lang}
                className="group flex items-start gap-3 rounded-xl border bg-card/70 p-3 text-left text-sm transition-colors outline-none hover:border-primary/40 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
              >
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Play className="size-3 fill-current" aria-hidden />
                </span>
                <span className="flex-1 leading-snug">“{d.text}”</span>
                <Badge variant="outline" className="shrink-0 rounded-full text-[0.7rem]">
                  {LANGS[d.lang].native}
                </Badge>
              </button>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60 py-5 text-center text-xs text-muted-foreground">
        Tareekh explains your case. It does not give legal advice. Free legal aid:{" "}
        <a href="tel:15100" className="font-medium text-foreground underline-offset-4 hover:underline">
          15100
        </a>
      </footer>
    </div>
  );
}

function daysUntil(date: string): number {
  return Math.ceil((new Date(`${date}T00:00:00+05:30`).getTime() - Date.now()) / 86_400_000);
}

function BotBubble({ children, lang }: { children: React.ReactNode; lang?: string }) {
  return (
    <div className="flex items-start gap-2.5" lang={lang}>
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground">
        <Landmark className="size-4" aria-hidden />
      </span>
      <div className="flex max-w-[88%] items-start gap-2 rounded-2xl rounded-tl-md bg-muted px-4 py-2.5 text-[0.95rem] leading-relaxed">{children}</div>
    </div>
  );
}

function IconTip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function ActionButton({ icon, label, onClick, primary }: { icon: React.ReactNode; label: string; onClick: () => void; primary?: boolean }) {
  return (
    <Button
      variant={primary ? "default" : "secondary"}
      onClick={onClick}
      className="h-auto flex-col gap-1.5 rounded-xl px-2 py-3 text-xs leading-tight whitespace-normal [&_svg:not([class*='size-'])]:size-5"
    >
      {icon}
      <span>{label}</span>
    </Button>
  );
}

