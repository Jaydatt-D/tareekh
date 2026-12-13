"use client";

// The mic on every page (not the chat, which has its own, and not the
// operator console). Say a command, or type it: it goes to /api/v1/command
// with this page's actions, and the page runs what comes back. A change is
// read back first and runs only after a spoken or tapped yes.
//
// It sits beside the page's heading (a PageMicSlot there), with its panel
// opening below it. Where a page has no slot, or the heading has scrolled out
// of sight, it floats at the bottom corner instead, so it is always in reach.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { LoaderCircle, Mic, Square, Undo2, X } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import type { Chosen, CommandChip, CommandReply } from "@/core/voice-commands/types";
import { COMMAND_WORDS } from "@/core/voice-commands/words";
import { speak, stopSpeaking, unlockAudio, warmSilero } from "@/components/app/voice-io";
import { captureMode, listenOnce, type Capture, type CaptureMode, type Heard } from "@/components/voice/capture";
import { describe, usePageActionList, type RunnableAction, type Undo } from "@/components/voice/page-actions";
import { UX_WORDS } from "@/core/i18n/ux-words";
import { cn } from "@/lib/utils";

type Phase = "idle" | "listening" | "thinking" | "speaking";

const MIC_USED = "tareekh.commands.used";
const micUsedListeners = new Set<() => void>();
function markMicUsed() {
  try {
    localStorage.setItem(MIC_USED, "1");
  } catch {
    // Private mode: the label shows again next time.
  }
  micUsedListeners.forEach((f) => f());
}
function useMicUsed(): boolean {
  return useSyncExternalStore(
    (on) => {
      micUsedListeners.add(on);
      return () => micUsedListeners.delete(on);
    },
    () => {
      try {
        return localStorage.getItem(MIC_USED) === "1";
      } catch {
        return true;
      }
    },
    () => true,
  );
}

/** How long a change made by voice can be taken back. */
const UNDO_MS = 10_000;

// The slots on screen, each added once React has hydrated it: the mic is
// never put into a part of the page React has not taken over yet (that
// would make React throw the server's page away and build it again).
const slots = new Set<HTMLElement>();
const slotListeners = new Set<() => void>();
const slotsChanged = () => slotListeners.forEach((f) => f());

/** Where the page mic sits on a page: beside its heading, or in its top bar. */
export function PageMicSlot({ className }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    slots.add(el);
    slotsChanged();
    return () => {
      slots.delete(el);
      slotsChanged();
    };
  }, []);
  return <span ref={ref} data-page-mic-slot className={cn("inline-flex shrink-0", className)} />;
}

/** The page's slot for the mic while it is on screen; null when there is none or it has scrolled away. */
function usePageMicSlot(): HTMLElement | null {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    let current: HTMLElement | null = null;
    let inView = true;
    let watch: IntersectionObserver | undefined;
    const pick = () => {
      // Phones and laptops may each have one (a top bar shown only on one): the visible one.
      const found = [...slots].find((el) => el.isConnected && el.getClientRects().length > 0) ?? null;
      if (found !== current) {
        watch?.disconnect();
        watch = undefined;
        current = found;
        inView = true;
        if (found) {
          watch = new IntersectionObserver(([entry]) => {
            inView = entry.isIntersecting;
            setSlot(inView ? current : null);
          });
          watch.observe(found);
        }
      }
      setSlot(current && inView ? current : null);
    };
    const first = requestAnimationFrame(pick);
    slotListeners.add(pick);
    window.addEventListener("resize", pick);
    return () => {
      cancelAnimationFrame(first);
      slotListeners.delete(pick);
      watch?.disconnect();
      window.removeEventListener("resize", pick);
    };
  }, []);
  return slot;
}

/** The page's words in reading order, for "read this page". */
export function pageText(): string {
  const main = document.querySelector("main");
  if (!main) return "";
  const parts: string[] = [];
  main.querySelectorAll<HTMLElement>("h1, h2, h3, p, li, dt, dd, th, td, blockquote, label").forEach((el) => {
    // Inside another listed element (a p in an li): read once, as part of the outer one.
    if (el.parentElement?.closest("p, li, dd, td, blockquote")) return;
    if (el.closest("[aria-hidden='true'], .sr-only, [hidden]")) return;
    const t = el.innerText.replace(/\s+/g, " ").trim();
    if (t && parts[parts.length - 1] !== t) parts.push(t);
  });
  return parts.join(". ").replace(/\.\s*\./g, ".").slice(0, 2000);
}

export function setAppLang(lang: Lang, router: ReturnType<typeof useRouter>) {
  localStorage.setItem("tareekh.lang", lang);
  document.documentElement.lang = lang;
  const url = new URL(window.location.href);
  url.searchParams.set("lang", lang);
  router.replace(`${url.pathname}${url.search}${url.hash}`);
  router.refresh();
}

export function PageMic({ lang, hideOn = [] }: { lang: Lang; hideOn?: string[] }) {
  const router = useRouter();
  const path = usePathname();
  const actionsNow = usePageActionList();
  const w = COMMAND_WORDS[lang];
  const [open, setOpen] = useState(false);
  const slot = usePageMicSlot();
  const micUsed = useMicUsed();
  // The panel opens below the mic when it sits in the page's heading.
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState("");
  const [said, setSaid] = useState("");
  const [chips, setChips] = useState<CommandChip[]>([]);
  const [pending, setPending] = useState<Chosen | null>(null);
  // A change just made, which can be taken back for a few seconds.
  const [undo, setUndo] = useState<Undo | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(t);
  }, [undo]);
  // A command still missing something ("which clients?"), finished by the next thing said.
  const asking = useRef<Chosen | null>(null);
  // Who the last command was about, for "send them another reminder".
  const lastTargets = useRef<string[]>([]);
  const [typed, setTyped] = useState("");
  const mode = useRef<CaptureMode | null>(null);
  const capture = useRef<Capture | null>(null);
  // The neural detector, ready before the first tap.
  useEffect(() => warmSilero(), []);
  const replyLang = useRef<Lang>(lang);
  const [shownLang, setShownLang] = useState<Lang>(lang);
  // Set once listen exists: a read-back listens again for the yes.
  const listenRef = useRef<(followUp?: boolean) => void>(() => {});

  // A new page: what was waiting there is gone.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPending(null);
    asking.current = null;
  }, [path]);

  const say = useCallback(async (text: string, url?: string | null, inLang: Lang = replyLang.current) => {
    setSaid(text);
    if (!text) return;
    setPhase("speaking");
    // No clip from the command route (the page's own words, or what an action
    // said): ask for a human voice before the browser's.
    await speak({ url: url ?? undefined, text, bcp47: LANGS[inLang].bcp47, lang: inLang });
    setPhase((p) => (p === "speaking" ? "idle" : p));
  }, []);

  /** Run what the command route chose. A string back is said instead of its reply. */
  const run = useCallback(
    async (chosen: Chosen, actions: RunnableAction[]): Promise<string | undefined> => {
      switch (chosen.id) {
        case "go_back":
          router.back();
          return undefined;
        case "stop":
          stopSpeaking();
          setOpen(false);
          return "";
        case "read_page":
          return pageText() || COMMAND_WORDS[replyLang.current].nothingToRead;
        case "set_lang":
          if (chosen.text && chosen.text in LANGS) setAppLang(chosen.text as Lang, router);
          return undefined;
      }
      const action = actions.find((a) => a.id === chosen.id);
      if (!action?.run) return undefined;
      try {
        const out = await action.run(chosen, replyLang.current);
        if (out && typeof out === "object") {
          if (out.undo) setUndo(() => out.undo!);
          return out.say;
        }
        return typeof out === "string" ? out : undefined;
      } catch (err) {
        return err instanceof Error && err.message ? err.message : COMMAND_WORDS[replyLang.current].notUnderstood;
      }
    },
    [router],
  );

  const send = useCallback(
    async (input: Heard, byVoice: boolean) => {
      const actions = actionsNow();
      if (!actions.length) return;
      setPhase("thinking");
      setChips([]);
      setUndo(null);
      if (input.text) setHeard(input.text);
      const form = new FormData();
      form.set("lang", lang);
      form.set("page", path);
      form.set("actions", JSON.stringify(describe(actions)));
      if (pending) form.set("pending", JSON.stringify(pending));
      else if (asking.current) form.set("asking", JSON.stringify(asking.current));
      if (lastTargets.current.length) form.set("context", JSON.stringify(lastTargets.current));
      if (input.text) form.set("text", input.text);
      else if (input.wav) form.set("audio", input.wav, "command.wav");
      let reply: CommandReply;
      try {
        const res = await fetch("/api/v1/command", { method: "POST", body: form });
        if (!res.ok) throw new Error(String(res.status));
        reply = (await res.json()) as CommandReply;
      } catch {
        setPhase("idle");
        await say(w.notUnderstood, null, lang);
        return;
      }
      replyLang.current = reply.lang;
      setShownLang(reply.lang);
      asking.current = reply.asking ?? null;
      const about = reply.do?.targets?.length ? reply.do.targets : reply.do?.target ? [reply.do.target] : reply.asking?.targets ?? [];
      if (about.length) lastTargets.current = about;
      setHeard(reply.heard);
      setChips(reply.chips ?? []);
      if (reply.confirm && reply.do) {
        setPending(reply.do);
        await say(reply.say, reply.url);
        // The yes may be spoken: listen once more, as the question asks.
        if (byVoice) listenRef.current(true);
        return;
      }
      setPending(null);
      let text = reply.say;
      let url = reply.url;
      // Handed to the chat: say what was found here first, then the chat takes the words.
      if (reply.do?.id === "ask_chat" && reply.do.text) {
        setPhase("idle");
        await say(text, url);
        setOpen(false);
        router.push(`/?ask=${encodeURIComponent(reply.do.text)}&lang=${reply.lang}`);
        return;
      }
      if (reply.do) {
        const out = await run(reply.do, actions);
        if (out !== undefined) {
          text = out;
          url = null;
        }
      }
      setPhase("idle");
      await say(text, url);
    },
    [actionsNow, lang, path, pending, router, run, say, w.notUnderstood],
  );

  const listen = useCallback(
    async (followUp = false) => {
      stopSpeaking();
      if (mode.current === null) {
        const status = await fetch("/api/v1/status")
          .then((r) => (r.ok ? (r.json() as Promise<{ speech?: { serverStt?: boolean } }>) : null))
          .catch(() => null);
        mode.current = captureMode(Boolean(status?.speech?.serverStt));
      }
      if (mode.current === "none") {
        if (!followUp) document.getElementById("page-mic-text")?.focus();
        return;
      }
      setPhase("listening");
      setLevel(0);
      try {
        const c = await listenOnce(mode.current, LANGS[lang].bcp47, setLevel);
        capture.current = c;
        const got = await c.done;
        capture.current = null;
        setLevel(0);
        if (!got) {
          setPhase("idle");
          // An unanswered follow-up stops quietly; a tap with nothing said is told.
          if (!followUp) await say(w.heardNothing, null, lang);
          return;
        }
        await send(got, true);
      } catch {
        capture.current = null;
        setPhase("idle");
        document.getElementById("page-mic-text")?.focus();
      }
    },
    [lang, say, send, w.heardNothing],
  );
  useEffect(() => {
    listenRef.current = (followUp) => void listen(followUp);
  }, [listen]);

  const stopAll = useCallback(() => {
    capture.current?.stop();
    capture.current = null;
    stopSpeaking();
    setPhase("idle");
  }, []);

  /** A tapped yes: run the change that was waiting, without another round trip. */
  const confirmTap = useCallback(async () => {
    const chosen = pending;
    if (!chosen) return;
    setPending(null);
    setChips([]);
    setPhase("thinking");
    const out = await run(chosen, actionsNow());
    setPhase("idle");
    await say(out ?? COMMAND_WORDS[replyLang.current].done, null);
  }, [actionsNow, pending, run, say]);

  /** Take back the change just made. */
  const undoTap = useCallback(async () => {
    const fn = undo;
    if (!fn) return;
    setUndo(null);
    setPhase("thinking");
    const ok = await fn().then(
      () => true,
      () => false,
    );
    setPhase("idle");
    router.refresh();
    await say(ok ? UX_WORDS[replyLang.current].undone : UX_WORDS[replyLang.current].undoFailed, null);
  }, [router, say, undo]);

  const cancelTap = useCallback(async () => {
    setPending(null);
    setChips([]);
    await say(COMMAND_WORDS[replyLang.current].cancelled, null);
  }, [say]);

  if (hideOn.includes(path)) return null;

  const busy = phase === "listening" || phase === "speaking";
  const docked = slot !== null;
  const button = (
    <button
      type="button"
      lang={lang}
      title={UX_WORDS[lang].commandsMic}
      onClick={(e) => {
        unlockAudio();
        markMicUsed();
        const r = e.currentTarget.getBoundingClientRect();
        setAnchor(docked ? { top: Math.round(r.bottom + 8), right: Math.max(16, Math.round(window.innerWidth - r.right)) } : null);
        setOpen(true);
        if (busy) stopAll();
        else if (phase !== "thinking") void listen();
      }}
      aria-label={busy ? w.close : w.speak}
      aria-pressed={phase === "listening"}
      className={cn(
        "press pointer-events-auto relative grid place-items-center rounded-full bg-ink text-paper transition-transform hover:bg-ink/90",
        docked ? "size-11" : "size-14 shadow-float",
        phase === "listening" && "scale-105",
      )}
    >
      {phase === "listening" && <span className="absolute inset-0 rounded-full bg-ink/30" style={{ transform: `scale(${1 + Math.min(level, 1) * 0.5})` }} aria-hidden />}
      {phase === "thinking" ? <LoaderCircle className={cn("relative animate-spin", docked ? "size-5" : "size-6")} aria-hidden /> : busy ? <Square className="relative size-5" aria-hidden /> : <Mic className={cn("relative", docked ? "size-5" : "size-6")} aria-hidden />}
    </button>
  );
  return (
    <>
    {slot &&
      createPortal(
        <span className="inline-flex items-center gap-2">
          {/* Until it is first used, the mic says what it is for (the chat's own mic is for questions). */}
          {!micUsed && (
            <span lang={lang} className="label hidden max-w-[12rem] text-right leading-tight text-ink2 sm:inline">
              {UX_WORDS[lang].commandsMic}
            </span>
          )}
          {button}
        </span>,
        slot,
      )}
    <div
      lang={lang}
      className={cn("pointer-events-none fixed z-40 flex flex-col items-end gap-3", !anchor && "right-4 bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] lg:right-6 lg:bottom-6")}
      style={anchor ? { top: anchor.top, right: anchor.right } : undefined}
    >
      {open && (
        <section aria-label={w.speak} className="pop pointer-events-auto w-[min(24rem,calc(100vw-2rem))] rounded-2xl border bg-sheet p-4 shadow-float">
          <div className="flex items-start justify-between gap-3">
            <p className="label pt-1" aria-live="polite">
              {phase === "listening" ? w.listening : phase === "thinking" ? w.thinking : w.speak}
            </p>
            <button type="button" onClick={() => (stopAll(), setOpen(false))} className="press -mt-1 -mr-1 grid size-9 place-items-center rounded-lg text-ink2 hover:bg-ink/5 hover:text-ink" aria-label={w.close}>
              <X className="size-4" aria-hidden />
            </button>
          </div>
          {heard && <p className="mt-2 text-sm text-ink2">“{heard}”</p>}
          {said && (
            <p className="mt-1.5 max-h-48 overflow-y-auto text-[0.95rem] leading-relaxed text-ink" role="status" data-testid="page-mic-reply">
              {said}
            </p>
          )}
          {undo && !pending && (
            <div className="mt-3">
              <button type="button" onClick={() => void undoTap()} className="press inline-flex h-10 items-center gap-1.5 rounded-xl border px-4 text-sm font-semibold hover:bg-ink/5">
                <Undo2 className="size-4" aria-hidden /> {UX_WORDS[shownLang].undo}
              </button>
            </div>
          )}
          {pending && (
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => void confirmTap()} className="press h-11 flex-1 rounded-xl bg-ink px-4 font-semibold text-paper hover:bg-ink/90">
                {COMMAND_WORDS[shownLang].yes}
              </button>
              <button type="button" onClick={() => void cancelTap()} className="press h-11 flex-1 rounded-xl border px-4 font-semibold hover:bg-ink/5">
                {COMMAND_WORDS[shownLang].no}
              </button>
            </div>
          )}
          {!pending && chips.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {chips.map((c) => (
                <li key={`${c.label}|${c.say}`}>
                  <button type="button" onClick={() => void send({ text: c.say }, false)} className="press min-h-9 rounded-full border bg-paper px-3 py-1.5 text-sm hover:bg-ink/5">
                    {c.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const text = typed.trim();
              if (!text) return;
              setTyped("");
              void send({ text }, false);
            }}
          >
            <input
              id="page-mic-text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={w.typeHere}
              aria-label={w.typeHere}
              autoComplete="off"
              className="h-10 min-w-0 flex-1 rounded-xl border bg-paper px-3 text-[0.95rem] outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
            />
            <button type="submit" className="press h-10 rounded-xl border px-3 text-sm font-semibold hover:bg-ink/5">
              {w.go}
            </button>
          </form>
        </section>
      )}
      {!slot && button}
    </div>
    </>
  );
}
