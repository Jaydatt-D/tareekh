"use client";

// The lawyer's page mic, in the language they chose (or switched to by saying
// "Tamil mein bolo"): it listens in that language and answers in the one spoken.
// The console's words stay in English; the picker sets the voice language,
// remembered on this device (the same choice the person side uses).

import { Languages } from "lucide-react";
import { LANGS, isLang } from "@/core/i18n/languages";
import { useAppLang } from "@/components/app/app-nav";
import { setChosenLang } from "@/components/app/app-lang";
import { LANG_CHOICES } from "@/components/app/language-sheet";
import { PageMic } from "@/components/voice/page-mic";
import { cn } from "@/lib/utils";

export function LawyerMic() {
  return <PageMic lang={useAppLang()} />;
}

/** The voice language for the lawyer's mic: a short select, in each language's own name. */
export function VoiceLangPicker({ className }: { className?: string }) {
  const lang = useAppLang();
  return (
    <label className={cn("flex h-9 items-center gap-2 rounded-lg border border-rule bg-paper px-2.5 text-[0.8125rem] text-ink2 focus-within:border-forest/50", className)}>
      <Languages className="size-4 shrink-0 text-forest" aria-hidden />
      <span className="shrink-0">Voice</span>
      <select
        aria-label="Voice language: the language the mic listens and answers in"
        value={lang}
        onChange={(e) => {
          if (isLang(e.target.value)) setChosenLang(e.target.value);
        }}
        className="min-w-0 flex-1 bg-transparent text-ink outline-none"
      >
        {LANG_CHOICES.map((l) => (
          <option key={l} value={l} lang={l}>
            {LANGS[l].native}
            {l === "en" ? "" : ` · ${LANGS[l].english}`}
          </option>
        ))}
      </select>
    </label>
  );
}
