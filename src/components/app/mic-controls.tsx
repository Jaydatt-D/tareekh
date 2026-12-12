"use client";

// What sits with the mic on any screen: a large Stop whenever the mic or the
// voice is on, the hands-free and headset switches, and a line saying why the
// mic did something (a noisy room, or it stopped reopening by itself).

import { Headphones, Square } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { MIC_WORDS } from "@/core/i18n/mic-words";
import type { MicApi } from "@/components/app/use-mic";
import { cn } from "@/lib/utils";

/** A large Stop: ends listening, a re-listen about to happen, and Tareekh's voice. */
export function StopButton({ lang, onStop, className }: { lang: Lang; onStop: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onStop}
      className={cn("press enter inline-flex h-12 min-w-32 items-center justify-center gap-2 rounded-full bg-ink px-6 text-base font-semibold text-paper shadow-soft hover:bg-ink/90", className)}
    >
      <Square className="size-4 fill-current" aria-hidden /> {MIC_WORDS[lang].stop}
    </button>
  );
}

/** The two switches: hands-free (the mic reopens after a question), and, in hands-free, a headset (talk over Tareekh). */
export function MicModeSwitches({ mic, lang, showHeadset = true, className }: { mic: Pick<MicApi, "mode" | "setMode" | "headset" | "setHeadset">; lang: Lang; showHeadset?: boolean; className?: string }) {
  const w = MIC_WORDS[lang];
  const handsFree = mic.mode === "hands_free";
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)} lang={lang}>
      <Switch on={handsFree} onChange={(on) => mic.setMode(on ? "hands_free" : "hold")} label={w.handsFree} />
      {handsFree && showHeadset && (
        <Switch on={mic.headset} onChange={mic.setHeadset} label={w.headset} icon={<Headphones className="size-3.5" aria-hidden />} compact />
      )}
    </div>
  );
}

/** `compact`: on a phone only the switch and its icon show (the label is still read out). */
function Switch({ on, onChange, label, icon, compact }: { on: boolean; onChange: (on: boolean) => void; label: string; icon?: React.ReactNode; compact?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={cn(
        "press inline-flex h-9 items-center gap-2 rounded-full border px-3 text-[0.8125rem] font-medium",
        on ? "border-forest/40 bg-forest-soft text-forest" : "bg-sheet text-ink2 hover:text-ink",
      )}
    >
      <span aria-hidden className={cn("relative h-4 w-7 rounded-full transition-colors", on ? "bg-forest" : "bg-ink2/30")}>
        <span className={cn("absolute top-0.5 left-0.5 size-3 rounded-full bg-paper transition-transform duration-220 ease-[var(--ease-out)]", on && "translate-x-3")} />
      </span>
      {icon}
      {compact ? <span className="max-sm:sr-only">{label}</span> : label}
    </button>
  );
}

/** The line under the mic when it has something to explain, else null. */
export function micHintText(hint: MicApi["hint"], lang: Lang): string | null {
  if (hint === "noisy") return MIC_WORDS[lang].noisyRoom;
  if (hint === "tap_to_talk") return MIC_WORDS[lang].tapToTalk;
  return null;
}
