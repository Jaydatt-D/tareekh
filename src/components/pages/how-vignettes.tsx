// Small pictures of the product for the "How it works" page, built from the
// same shapes the app uses (your words in navy, Tareekh's in grey, the date
// on a calendar leaf). They are illustrations: hidden from screen readers,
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
        "relative flex min-h-[13.5rem] flex-col justify-center gap-3 overflow-hidden rounded-2xl border bg-card p-4 shadow-soft sm:p-5",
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
      <div className="ml-auto flex max-w-full items-center gap-2.5 rounded-2xl rounded-br-md bg-stamp px-3 py-2.5 text-stamp-foreground">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-stamp-foreground/15">
          <Mic className="size-4" />
        </span>
        <span className="flex h-7 items-center gap-[3px]">
          {WAVE.map((h, i) => (
            <span key={i} className={cn("w-[3px] rounded-full bg-stamp-foreground/85", i >= 14 && "hidden sm:block")} style={{ height: `${h}px` }} />
          ))}
        </span>
        <span className="tnum text-xs font-medium">0:04</span>
      </div>
      <p className="ml-auto max-w-[16rem] text-right text-sm text-ink/80">
        <span lang="hi">“राम प्रसाद बनाम श्याम लाल, पटना”</span>
      </p>
      <div className="mt-1 flex flex-wrap justify-end gap-1.5 text-xs text-muted-foreground">
        <span className="rounded-md bg-muted px-2 py-0.5">CNR</span>
        <span className="rounded-md bg-muted px-2 py-0.5">Names</span>
        <span className="rounded-md bg-muted px-2 py-0.5">Photo</span>
      </div>
    </Frame>
  );
}

/** 2. Tareekh reads back the case it found; you say yes. */
export function CheckVignette() {
  return (
    <Frame>
      <div className="mr-auto w-full max-w-[17rem] rounded-2xl rounded-bl-md bg-muted px-3.5 py-3">
        <p className="text-xs font-semibold text-muted-foreground">Tareekh</p>
        <p className="mt-0.5 text-sm font-semibold text-ink">Is this your case?</p>
        <div className="mt-2 rounded-lg border bg-card px-3 py-2">
          <p className="truncate text-sm font-medium text-ink">Ram Prasad – Shyam Lal</p>
          <p className="truncate text-xs text-muted-foreground">Civil Court, Patna</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-stamp px-3 py-1.5 text-sm font-semibold text-stamp-foreground ring-4 ring-stamp/20">
          <Check className="size-4" /> Yes, that’s right
        </span>
        <span className="inline-flex items-center rounded-lg border bg-card px-3 py-1.5 text-sm font-medium text-ink">No</span>
      </div>
    </Frame>
  );
}

/** 3. You hear the date, and a reminder comes two days before. */
export function DateVignette() {
  return (
    <Frame>
      <div className="flex items-center gap-4">
        <div className="w-[5.5rem] shrink-0 overflow-hidden rounded-xl border bg-card text-center shadow-soft">
          <p className="bg-board py-1 text-xs font-semibold tracking-wide text-board-ink uppercase">Jan</p>
          <p className="tnum pt-1 text-[2.5rem] leading-none font-bold text-ink">14</p>
          <p className="pb-2 text-xs text-muted-foreground">Wed</p>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Next hearing</p>
          <p className="text-base font-semibold text-ink">Evidence</p>
          <p className="mt-1.5 inline-flex rounded-full bg-signal px-2.5 py-0.5 text-xs font-semibold text-signal-ink">in 2 days</p>
        </div>
      </div>
      <div className="flex items-start gap-2.5 rounded-xl border bg-paper px-3 py-2.5">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-stamp-soft text-stamp">
          <BellRing className="size-3.5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink">Reminder · WhatsApp</p>
          <p className="text-xs text-muted-foreground">Your hearing is on Wed 14 Jan, Civil Court, Patna.</p>
        </div>
      </div>
    </Frame>
  );
}
