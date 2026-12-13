"use client";

// The input bar: type, or use the mic (the one bold mark on the screen,
// forest ink; vermillion while it listens, with the voice drawn as a wave).
// Hands-free: tap to speak, the turn ends when you pause. Hold mode (a noisy
// room): hold while speaking, let go to send; a quick tap keeps it open until
// the next tap. Photo, language and sound sit quietly on the left.
// While someone types, the mic crossfades into Send, and back when the box empties.

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Camera, Mic, Square, Volume2, VolumeX } from "lucide-react";
import type { ui } from "@/core/i18n/ui";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export type Phase = "idle" | "listening" | "thinking" | "speaking";

// The mic/Send swap: fade and scale, ~300ms in and ~200ms out, on the same ease
// as everything else. Reduced motion: a plain fade. `visibility` rides along so
// the hidden one leaves the accessibility tree once it has faded.
const swap = "transition-[opacity,scale,visibility,background-color] ease-[var(--ease-out)] motion-reduce:transition-[opacity,visibility] motion-reduce:scale-100";
const shown = "visible scale-100 opacity-100 duration-300";
const gone = "invisible pointer-events-none scale-[0.6] opacity-0 duration-200";

export function Composer({
  draft,
  onDraft,
  onSubmit,
  phase,
  level,
  onMic,
  micLabel,
  onPhoto,
  muted,
  onToggleMute,
  languageButton,
  labels: l,
  focusKey,
  intro,
  micTitle,
  switches,
}: {
  draft: string;
  onDraft: (v: string) => void;
  onSubmit: () => void;
  phase: Phase;
  level: number;
  /** The mic's press and release (hold mode), and a keyboard press. */
  onMic: { press: () => void; release: () => void; toggle: () => void };
  /** What the mic does now ("Hold to talk", "Tap to speak", "Stop"). */
  micLabel?: string;
  onPhoto: () => void;
  muted: boolean;
  onToggleMute: () => void;
  languageButton: React.ReactNode;
  labels: ReturnType<typeof ui>;
  /** Changes when the box should take focus (e.g. the mic isn't available). */
  focusKey?: number;
  /** Before the first question: the mic stretches into these words once, then settles back. */
  intro?: { label: string; short: string };
  /** What the mic is for, shown when the pointer rests on it. */
  micTitle?: string;
  /** The mic's switches (hands-free, headset), under the box. */
  switches?: React.ReactNode;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const busy = phase === "thinking";
  const listening = phase === "listening";
  const typed = draft.trim().length > 0;

  // Grow with the text, up to about six lines.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [draft]);

  useEffect(() => {
    if (focusKey) box.current?.focus();
  }, [focusKey]);

  // The mic introduces itself once: a beat after the page settles it stretches
  // into "Tap and speak", holds while it's read, and goes back to a round mic.
  // Any tap or key elsewhere sends it back at once, so it never sits over the tools.
  const hasIntro = Boolean(intro);
  const [introOpen, setIntroOpen] = useState(false);
  useEffect(() => {
    if (!hasIntro) return;
    const open = window.setTimeout(() => setIntroOpen(true), 500);
    const close = window.setTimeout(() => setIntroOpen(false), 500 + 3800);
    return () => {
      window.clearTimeout(open);
      window.clearTimeout(close);
    };
  }, [hasIntro]);
  useEffect(() => {
    if (!introOpen) return;
    const settle = () => setIntroOpen(false);
    window.addEventListener("keydown", settle);
    window.addEventListener("pointerdown", settle);
    return () => {
      window.removeEventListener("keydown", settle);
      window.removeEventListener("pointerdown", settle);
    };
  }, [introOpen]);
  const introShown = introOpen && hasIntro && phase === "idle" && !typed;

  return (
    <>
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (typed && !busy) onSubmit();
      }}
      className={cn(
        "rounded-[1.75rem] border bg-sheet shadow-float transition-[border-color,box-shadow] duration-200 focus-within:border-forest/45",
        listening && "border-verm/50 shadow-[0_0_0_4px_color-mix(in_srgb,var(--verm)_12%,transparent)]",
      )}
    >
      <textarea
        ref={box}
        value={draft}
        onChange={(e) => onDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (typed && !busy) onSubmit();
          }
        }}
        rows={1}
        maxLength={500}
        name="question"
        autoComplete="off"
        aria-label={l.typeInstead}
        placeholder={listening ? l.listening : `${l.typePlaceholder}…`}
        className="block max-h-[168px] w-full resize-none bg-transparent px-5 pt-4 pb-1 text-base leading-relaxed text-ink outline-none placeholder:text-ink2/80"
      />
      <div className="flex items-center gap-0.5 px-2.5 pt-1 pb-2.5">
        {listening && <Wave level={level} />}
        {/* The tools; on the narrowest phones they scroll sideways rather than wrap. */}
        <span className={cn("-my-1 flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", listening && "hidden")}>
        <ToolButton label={l.photo} onClick={onPhoto} disabled={busy}>
          <Camera aria-hidden />
        </ToolButton>
        {languageButton}
        {/* Named for what a tap does: turn the sound on, or off. */}
        <ToolButton label={muted ? l.soundOn : l.soundOff} onClick={onToggleMute} active={muted}>
          {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
        </ToolButton>
        </span>
        {/* Mic and Send share one spot and crossfade: the one leaving shrinks and fades
            a little faster than the one arriving grows in. */}
        <div className="relative ml-auto grid size-14 place-items-center *:[grid-area:1/1]">
          {intro && (
            // The mic, stretched: decoration for the eye (the mic button itself is the control).
            <span aria-hidden data-open={introShown} className="mic-intro absolute top-0 right-0 flex h-14 items-center rounded-full bg-forest pr-[4.25rem] pl-6 font-semibold whitespace-nowrap text-on-forest">
              <span className="mic-intro-label">
                <span className="sm:hidden">{intro.short}</span>
                <span className="hidden sm:inline">{intro.label}</span>
              </span>
            </span>
          )}
          <MicButton listening={listening} level={level} disabled={busy} mic={onMic} label={listening ? l.stop : (micLabel ?? l.tapToSpeak)} title={micTitle} hidden={typed} />
          <button
            type="submit"
            disabled={busy || !typed}
            aria-label={l.send}
            inert={!typed}
            className={cn(
              "grid size-12 place-items-center rounded-full bg-forest text-on-forest shadow-soft hover:bg-forest/90",
              swap,
              typed ? shown : gone,
              typed && busy && "opacity-40",
            )}
          >
            <ArrowUp className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    </form>
    {/* The mic's switches sit under the box, small, clear of the mic and its first-time stretch. */}
    {switches && <div className="mt-2 flex justify-center">{switches}</div>}
    </>
  );
}

/** `active`: shown as switched on (sound off, say). The label already says what a tap does. */
function ToolButton({ label, onClick, children, active, disabled }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean; disabled?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={label}
          className={cn("press grid size-10 place-items-center rounded-lg text-ink2 hover:bg-ledger hover:text-ink disabled:opacity-40 [&_svg]:size-[1.2rem]", active && "bg-ledger text-ink")}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function MicButton({ listening, level, disabled, mic, label, title, hidden }: { listening: boolean; level: number; disabled: boolean; mic: { press: () => void; release: () => void; toggle: () => void }; label: string; title?: string; hidden: boolean }) {
  return (
    <span inert={hidden} className={cn("relative grid size-14 place-items-center", swap, hidden ? gone : shown)}>
      <span
        aria-hidden
        className="mic-level absolute inset-0 rounded-full bg-verm/20"
        style={{ transform: `scale(${listening ? 1.1 + level * 0.6 : 0.7})`, opacity: listening ? 1 : 0 }}
      />
      {/* Forest ink: the one place on the screen that says "act here". Vermillion while it listens. */}
      <button
        type="button"
        // A pointer: pressed and let go (hold-to-talk). A keyboard (detail 0): a press.
        onPointerDown={(e) => {
          if (disabled || e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          mic.press();
        }}
        onPointerUp={() => !disabled && mic.release()}
        onPointerCancel={() => !disabled && mic.release()}
        onClick={(e) => {
          if (e.detail === 0 && !disabled) mic.toggle();
        }}
        onContextMenu={(e) => e.preventDefault()}
        disabled={disabled}
        aria-label={label}
        title={title}
        className={cn(
          "press relative grid size-14 touch-none select-none place-items-center rounded-full shadow-soft disabled:opacity-50 [-webkit-touch-callout:none]",
          listening ? "bg-verm text-paper" : "bg-forest text-on-forest hover:bg-forest/90",
        )}
      >
        {listening ? <Square key="stop" className="swap-in size-5 fill-current" aria-hidden /> : <Mic key="mic" className="swap-in size-6" aria-hidden />}
      </button>
    </span>
  );
}

/**
 * The voice as it arrives: a row of bars drifting left, the newest on the
 * right, each as tall as the voice was when it came in. Drawn every frame:
 * the level is eased (no jumps between readings) and the row slides by a
 * fraction of a bar between new ones, so it flows instead of stepping.
 * Reduced motion: the row doesn't slide; the bars only change height.
 */
const BARS = 64;
const PITCH = 6; // 3px bar + 3px gap
const STEP_MS = 90; // a new bar this often

function Wave({ level }: { level: number }) {
  const row = useRef<HTMLSpanElement>(null);
  const target = useRef(level);
  useEffect(() => {
    target.current = level;
  }, [level]);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const bars = Array.from(el.children) as HTMLElement[];
    const heights = bars.map(() => 0.1);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let eased = 0;
    let last = performance.now();
    let since = 0;
    let frame = 0;
    const draw = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      eased += (target.current - eased) * (1 - Math.exp(-dt / 60));
      since += dt;
      while (since >= STEP_MS) {
        since -= STEP_MS;
        heights.shift();
        heights.push(Math.max(0.1, Math.min(1, eased * 1.6)));
      }
      // The newest bar breathes with the voice until the next one arrives.
      heights[heights.length - 1] = Math.max(heights[heights.length - 1], Math.min(1, eased * 1.6));
      el.style.transform = still ? "" : `translate3d(${(-since / STEP_MS) * PITCH}px,0,0)`;
      for (let i = 0; i < bars.length; i++) bars[i].style.transform = `scaleY(${heights[i].toFixed(3)})`;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <span aria-hidden className="flex h-10 flex-1 items-center justify-end overflow-hidden px-3 [mask-image:linear-gradient(to_right,transparent,black_18%,black_94%,transparent)]">
      <span ref={row} className="flex h-full items-center gap-[3px] will-change-transform">
        {Array.from({ length: BARS }, (_, i) => (
          <span key={i} className="h-full w-[3px] shrink-0 origin-center rounded-full bg-verm" style={{ opacity: 0.45 + (i / BARS) * 0.55, transform: "scaleY(0.1)" }} />
        ))}
      </span>
    </span>
  );
}
