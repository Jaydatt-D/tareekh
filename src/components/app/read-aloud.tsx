"use client";

// For people who can't read the page well, without the mic: read the page
// aloud, and make all of its text larger. Both sit in the menu on phones and
// the sidebar on laptops.

import { useEffect, useState, useSyncExternalStore } from "react";
import { Square, Type, Volume2 } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { UX_WORDS } from "@/core/i18n/ux-words";
import { TEXT_KEY } from "@/lib/theme-script";
import { speak, stopSpeaking, unlockAudio } from "@/components/app/voice-io";
import { pageText } from "@/components/voice/page-mic";
import { cn } from "@/lib/utils";

const textListeners = new Set<() => void>();
function setLargeText(on: boolean) {
  try {
    if (on) localStorage.setItem(TEXT_KEY, "large");
    else localStorage.removeItem(TEXT_KEY);
  } catch {
    // Private mode: larger for this page only.
  }
  if (on) document.documentElement.dataset.text = "large";
  else delete document.documentElement.dataset.text;
  textListeners.forEach((f) => f());
}
export function useLargeText(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (f) => {
      textListeners.add(f);
      return () => textListeners.delete(f);
    },
    () => document.documentElement.dataset.text === "large",
    () => false,
  );
  return [on, setLargeText];
}

/** Read the page on screen aloud, in its language; tapped again, stop. */
export function useReadPage(lang: Lang): { reading: boolean; toggle: () => void } {
  const [reading, setReading] = useState(false);
  useEffect(() => () => stopSpeaking(), []);
  const toggle = () => {
    if (reading) {
      stopSpeaking();
      setReading(false);
      return;
    }
    const text = pageText();
    if (!text) return;
    unlockAudio();
    setReading(true);
    void speak({ text: text.slice(0, 4000), bcp47: LANGS[lang].bcp47 }).finally(() => setReading(false));
  };
  return { reading, toggle };
}

const row = "press flex h-10 w-full items-center gap-2.5 rounded-lg px-2 text-[0.9375rem] text-ink/80 hover:bg-ledger/70 hover:text-ink";

/** The sidebar's two rows: read this page, larger text. */
export function ReadAloudRows({ lang }: { lang: Lang }) {
  const w = UX_WORDS[lang];
  const { reading, toggle } = useReadPage(lang);
  const [large, setLarge] = useLargeText();
  return (
    <div className="space-y-0.5" lang={lang}>
      <button type="button" onClick={toggle} aria-pressed={reading} className={row}>
        {reading ? <Square className="size-4 shrink-0" aria-hidden /> : <Volume2 className="size-4 shrink-0" aria-hidden />}
        <span className="truncate">{reading ? w.stopReading : w.readPage}</span>
      </button>
      <button type="button" onClick={() => setLarge(!large)} aria-pressed={large} className={cn(row, large && "bg-forest-soft text-ink")}>
        <Type className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{w.largerText}</span>
      </button>
    </div>
  );
}
