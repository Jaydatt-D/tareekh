"use client";

// The input bar: type, or tap the mic (the one bold mark on the screen,
// marigold in both themes). Photo, language and sound sit quietly on the left.
// While someone types, the mic crossfades into Send, and back when the box empties.

import { useEffect, useRef } from "react";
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
  onPhoto,
  muted,
  onToggleMute,
  languageButton,
  labels: l,
  focusKey,
}: {
  draft: string;
  onDraft: (v: string) => void;
  onSubmit: () => void;
  phase: Phase;
  level: number;
  onMic: () => void;
  onPhoto: () => void;
  muted: boolean;
  onToggleMute: () => void;
  languageButton: React.ReactNode;
  labels: ReturnType<typeof ui>;
  /** Changes when the box should take focus (e.g. the mic isn't available). */
  focusKey?: number;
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

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (typed && !busy) onSubmit();
      }}
      className={cn(
        "rounded-2xl border bg-card shadow-float transition-[border-color,box-shadow] duration-200 focus-within:border-stamp/45",
        listening && "border-tareekh/50 shadow-[0_0_0_4px_color-mix(in_srgb,var(--tareekh)_12%,transparent)]",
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
        className="block max-h-[168px] w-full resize-none bg-transparent px-5 pt-4 pb-1 text-base leading-relaxed text-ink outline-none placeholder:text-muted-foreground/80"
      />
      <div className="flex items-center gap-0.5 px-2.5 pt-1 pb-2.5">
        <ToolButton label={l.photo} onClick={onPhoto} disabled={busy}>
          <Camera aria-hidden />
        </ToolButton>
        {languageButton}
        {/* Named for what a tap does: turn the sound on, or off. */}
        <ToolButton label={muted ? l.soundOn : l.soundOff} onClick={onToggleMute} active={muted}>
          {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
        </ToolButton>
        {/* Mic and Send share one spot and crossfade: the one leaving shrinks and fades
            a little faster than the one arriving grows in. */}
        <div className="relative ml-auto grid size-14 place-items-center *:[grid-area:1/1]">
          <MicButton listening={listening} level={level} disabled={busy} onClick={onMic} label={listening ? l.stop : l.tapToSpeak} hidden={typed} />
          <button
            type="submit"
            disabled={busy || !typed}
            aria-label={l.send}
            inert={!typed}
            className={cn(
              "grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-soft hover:bg-primary/90",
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
          className={cn("press grid size-10 place-items-center rounded-lg text-ink/70 hover:bg-ink/5 hover:text-ink disabled:opacity-40 [&_svg]:size-[1.2rem]", active && "bg-ink/[0.07] text-ink")}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function MicButton({ listening, level, disabled, onClick, label, hidden }: { listening: boolean; level: number; disabled: boolean; onClick: () => void; label: string; hidden: boolean }) {
  return (
    <span inert={hidden} className={cn("relative grid size-14 place-items-center", swap, hidden ? gone : shown)}>
      <span
        aria-hidden
        className="mic-level absolute inset-0 rounded-full bg-tareekh/20"
        style={{ transform: `scale(${listening ? 1.1 + level * 0.6 : 0.7})`, opacity: listening ? 1 : 0 }}
      />
      {/* Marigold in both themes: the one place on the screen that says "act here". Red while it listens. */}
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className={cn(
          "press relative grid size-14 place-items-center rounded-full shadow-soft disabled:opacity-50",
          listening ? "bg-tareekh text-tareekh-foreground" : "bg-signal text-signal-ink hover:bg-signal/90",
        )}
      >
        {listening ? <Square key="stop" className="swap-in size-5 fill-current" aria-hidden /> : <Mic key="mic" className="swap-in size-6" aria-hidden />}
      </button>
    </span>
  );
}
