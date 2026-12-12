"use client";

// Choosing a language: a pill that names the current language, and a sheet
// of large tiles (a drawer on phones, a dialog on desktop). "Automatic"
// follows whatever language the person speaks.

import { Check, Languages } from "lucide-react";
import type { Lang, PhraseLang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { cn } from "@/lib/utils";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";

/** The languages a person can choose, in the order the picker shows them. */
export const LANG_CHOICES: PhraseLang[] = ["hi", "en", "bn", "mr", "ta", "te", "kn", "ml", "gu", "pa"];

export function LanguageButton({ lang, pinned, onOpen, className }: { lang: Lang; pinned: Lang | null; onOpen: () => void; className?: string }) {
  const l = ui(lang);
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="lang-button"
      aria-haspopup="dialog"
      aria-label={`${l.chooseLanguage}: ${pinned ? LANGS[pinned].native : l.autoLanguage}`}
      className={cn("press inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-ink/80 hover:bg-ink/5 hover:text-ink", className)}
    >
      <Languages className="size-[1.1rem] text-stamp" aria-hidden />
      <span lang={pinned ?? undefined}>{pinned ? LANGS[pinned].native : l.autoLanguage}</span>
    </button>
  );
}

export function LanguageSheet({
  open,
  onClose,
  lang,
  pinned,
  langs,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  pinned: Lang | null;
  langs: PhraseLang[];
  onPick: (next: PhraseLang | null) => void;
}) {
  const l = ui(lang);
  const choose = (next: PhraseLang | null) => {
    onPick(next);
    onClose();
  };
  return (
    <ResponsiveSheet open={open} onOpenChange={(o) => !o && onClose()} title={l.chooseLanguage} closeLabel={l.close}>
      <div role="radiogroup" aria-label={l.chooseLanguage} className="grid grid-cols-2 gap-2">
        <Tile active={!pinned} onClick={() => choose(null)} className="col-span-2" native={l.autoLanguage} english="Detect from speech" />
        {langs.map((code) => (
          <Tile key={code} active={pinned === code} onClick={() => choose(code)} native={LANGS[code].native} english={LANGS[code].english} lang={code} />
        ))}
      </div>
    </ResponsiveSheet>
  );
}

function Tile({ active, onClick, native, english, lang, className }: { active: boolean; onClick: () => void; native: string; english: string; lang?: string; className?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={native}
      onClick={onClick}
      autoFocus={active}
      className={cn(
        "press flex min-h-16 items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-left",
        active ? "border-stamp bg-stamp-soft text-ink" : "border-border bg-card text-ink hover:border-ink/25",
        className,
      )}
    >
      <span className="min-w-0">
        <span lang={lang} className="block text-[1.05rem] leading-tight font-semibold">
          {native}
        </span>
        <span className="block text-xs text-muted-foreground">{english}</span>
      </span>
      {active && <Check className="size-5 shrink-0 text-stamp" aria-hidden />}
    </button>
  );
}
