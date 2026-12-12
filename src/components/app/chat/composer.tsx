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
        <span className={cn("contents", listening && "hidden")}>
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
          <MicButton listening={listening} level={level} disabled={busy} mic={onMic} label={listening ? l.stop : (micLabel ?? l.tapToSpeak)} hidden={typed} />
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

function MicButton({ listening, level, disabled, mic, label, hidden }: { listening: boolean; level: number; disabled: boolean; mic: { press: () => void; release: () => void; toggle: () => void }; label: string; hidden: boolean }) {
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
 * The voice as it arrives: a row of bars, the newest on the right, each as tall
 * as the level was when it came in. Reduced motion: the bars hold still.
 */
function Wave({ level }: { level: number }) {
  const bar = (v: number) => Math.max(0.12, Math.min(1, v * 1.6));
  const [wave, setWave] = useState({ level, bars: Array.from({ length: 28 }, () => 0.12) });
  // A new level pushes a bar in on the right (React's "adjust state while rendering").
  if (wave.level !== level) setWave({ level, bars: [...wave.bars.slice(1), bar(level)] });
  return (
    <span aria-hidden className="flex h-10 flex-1 items-center gap-[3px] px-3">
      {wave.bars.map((h, i) => (
        <span
          key={i}
          className="w-[3px] rounded-full bg-verm transition-[height] duration-100 ease-out motion-reduce:transition-none"
          style={{ height: `${Math.round(h * 100)}%`, opacity: 0.35 + (i / wave.bars.length) * 0.65 }}
        />
      ))}
    </span>
  );
}
