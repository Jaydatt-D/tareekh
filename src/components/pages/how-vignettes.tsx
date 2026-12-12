// Small pictures of the product for the "How it works" page, built from the
// same shapes the app uses (the voice bar, the read-back card, the date on
// a marigold tile). They are illustrations: hidden from screen readers,
// whose users get the caption under each one instead.

import { BellRing, Check, Mic } from "lucide-react";
import { cn } from "@/lib/utils";

// A fixed, hand-picked waveform so server and client draw the same bars.
const WAVE = [5, 9, 14, 8, 18, 22, 12, 7, 16, 24, 19, 10, 6, 13, 20, 15, 9, 5, 11, 7];

function Frame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative flex min-h-[12rem] flex-col justify-center gap-3 overflow-hidden",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** 1. You speak: a voice message with its waveform, and what was heard. */
export function SpeakVignette() {
  return (
    <Frame>
      <div className="mx-auto flex max-w-full items-center gap-2.5 rounded-full border bg-sheet py-2 pr-4 pl-2 text-forest shadow-soft">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-forest text-on-forest">
          <Mic className="size-4" />
        </span>
        <span className="flex h-7 items-center gap-[3px]">
          {WAVE.map((h, i) => (
            <span key={i} className={cn("w-[3px] rounded-full bg-forest/80", i >= 14 && "hidden sm:block")} style={{ height: `${h}px` }} />
          ))}
        </span>
        <span className="label tnum">0:04</span>
      </div>
      <p className="mx-auto max-w-[16rem] text-center text-sm text-ink2">
        <span lang="hi">“राम प्रसाद बनाम श्याम लाल, पटना”</span>
      </p>
      <div className="mt-1 flex flex-wrap justify-center gap-1.5">
        <span className="label rounded-md bg-sheet px-2 py-0.5">CNR</span>
        <span className="label rounded-md bg-sheet px-2 py-0.5">Names</span>
        <span className="label rounded-md bg-sheet px-2 py-0.5">Photo</span>
      </div>
    </Frame>
  );
}

/** 2. Tareekh reads back the case it found; you say yes. */
export function CheckVignette() {
  return (
    <Frame>
      <div className="mx-auto w-full max-w-[17rem] rounded-xl border bg-sheet px-4 py-3.5 shadow-soft">
        <p className="label">Is this your case?</p>
        <p className="display mt-1.5 truncate text-[1.4rem] text-ink">Ram Prasad v. Shyam Lal</p>
        <p className="truncate text-xs text-ink2">Civil Court, Patna</p>
      </div>
      <div className="mx-auto flex flex-wrap justify-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-forest px-3 py-1.5 text-sm font-semibold text-on-forest ring-4 ring-forest/15">
          <Check className="size-4" /> Yes, that’s right
        </span>
        <span className="inline-flex items-center rounded-lg border bg-sheet px-3 py-1.5 text-sm font-medium text-ink">No</span>
      </div>
    </Frame>
  );
}

/** 3. You hear the date, and a reminder comes two days before. */
export function DateVignette() {
  return (
    <Frame>
      <div className="flex items-center gap-4">
        <div className="w-[5rem] shrink-0 overflow-hidden rounded-xl bg-marigold text-center text-on-marigold shadow-soft">
          <p className="pt-2 font-mono text-[0.625rem] uppercase">Jan</p>
          <p className="display tnum text-[2.75rem] leading-none">14</p>
          <p className="pb-2 font-mono text-[0.625rem] uppercase">Wed</p>
        </div>
        <div className="min-w-0">
          <p className="label">Next hearing</p>
          <p className="display text-[1.4rem] text-ink">Evidence</p>
          <p className="stamp-mark mt-1.5 inline-flex">in 2 days</p>
        </div>
      </div>
      <div className="flex items-start gap-2.5 rounded-xl border bg-sheet px-3 py-2.5">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-forest-soft text-forest">
          <BellRing className="size-3.5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink">Reminder · WhatsApp</p>
          <p className="text-xs text-ink2">Your hearing is on Wed 14 Jan, Civil Court, Patna.</p>
        </div>
      </div>
    </Frame>
  );
}
