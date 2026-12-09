"use client";

// Choosing a language: one button that names the current language, and a
// sheet of large tiles that rises from the bottom edge, where a thumb is.
// The sheet follows the finger when dragged down and is flicked away with a
// quick swipe (Apple: direct manipulation; Emil Kowalski: velocity, not only
// distance). Escape, the scrim and the close button also dismiss it.

import { useCallback, useEffect, useRef } from "react";
import { Check, Languages, X } from "lucide-react";
import type { Lang, PhraseLang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { cn } from "@/lib/utils";

export function LanguageButton({ lang, pinned, onOpen }: { lang: Lang; pinned: Lang | null; onOpen: () => void }) {
  const l = ui(lang);
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="lang-button"
      aria-haspopup="dialog"
      aria-label={`${l.chooseLanguage}: ${pinned ? LANGS[pinned].native : l.autoLanguage}`}
      className="press inline-flex h-11 items-center gap-2 rounded-full bg-card pr-4 pl-3 font-semibold text-ink ring-1 ring-border hover:ring-ink/30"
    >
      <Languages className="size-5 text-stamp" aria-hidden />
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
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; id: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    // Focus the chosen language so keyboard and screen-reader users start there.
    const checked = panel.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    requestAnimationFrame(() => checked?.focus({ preventScroll: true }));
    return () => {
      window.removeEventListener("keydown", onKey);
      html.style.overflow = before;
    };
  }, [open, onClose]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (drag.current) return; // ignore a second finger
    drag.current = { y: e.clientY, t: performance.now(), id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (panel.current) panel.current.style.transition = "none";
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !panel.current) return;
    const dy = e.clientY - d.y;
    // Down follows the finger 1:1; up resists, like a rubber band.
    const y = dy >= 0 ? dy : -((-dy * 0.55 * 60) / (60 + 0.55 * -dy));
    panel.current.style.transform = `translateY(${y}px)`;
  }, []);

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId || !panel.current) return;
      drag.current = null;
      const dy = e.clientY - d.y;
      const velocity = dy / Math.max(1, performance.now() - d.t);
      panel.current.style.transition = "";
      panel.current.style.transform = "";
      if (dy > 120 || (dy > 12 && velocity > 0.11)) onClose();
    },
    [onClose],
  );

  const choose = (next: PhraseLang | null) => {
    onPick(next);
    onClose();
  };

  return (
    <div className="sheet fixed inset-0 z-50" data-open={open} inert={!open} aria-hidden={!open}>
      <div className="sheet-scrim absolute inset-0 bg-ink/40" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={l.chooseLanguage}
        className="sheet-panel absolute inset-x-0 bottom-0 mx-auto max-h-[88dvh] max-w-xl overflow-y-auto rounded-t-[1.75rem] bg-card pb-[max(env(safe-area-inset-bottom),1rem)] shadow-[0_-12px_40px_-20px_color-mix(in_srgb,var(--ink)_45%,transparent)]"
      >
        <div
          className="sticky top-0 z-10 cursor-grab touch-none bg-card px-5 pt-2.5 pb-3 select-none active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-border" />
          <div className="mt-3 flex items-center justify-between gap-3">
            <h2 className="display text-xl text-ink">{l.chooseLanguage}</h2>
            <button type="button" onClick={onClose} onPointerDown={(e) => e.stopPropagation()} aria-label={l.close} className="press grid size-11 place-items-center rounded-full bg-paper text-ink hover:bg-muted">
              <X className="size-5" aria-hidden />
            </button>
          </div>
        </div>
        <div role="radiogroup" aria-label="Language" className="grid grid-cols-2 gap-2 px-5 pt-1">
          <Tile active={!pinned} onClick={() => choose(null)} className="col-span-2" native={l.autoLanguage} english="Detect from speech" />
          {langs.map((code) => (
            <Tile key={code} active={pinned === code} onClick={() => choose(code)} native={LANGS[code].native} english={LANGS[code].english} lang={code} />
          ))}
        </div>
      </div>
    </div>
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
      className={cn(
        "press flex min-h-16 items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-left ring-1",
        active ? "bg-ink text-white ring-ink" : "bg-paper text-ink ring-transparent hover:ring-ink/20",
        className,
      )}
    >
      <span className="min-w-0">
        <span lang={lang} className="display block text-lg leading-tight">
          {native}
        </span>
        <span className={cn("block text-xs", active ? "text-white/70" : "text-muted-foreground")}>{english}</span>
      </span>
      {active && <Check className="size-5 shrink-0" aria-hidden />}
    </button>
  );
}
