"use client";

// One line of the conversation. Tareekh's replies sit on the page beside its
// mark, without a bubble: a voice, written down. The person's words are a
// soft bubble on the right. Only the newest reply keeps its buttons.

import { useEffect, useRef } from "react";
import { FileText, Phone, Volume2 } from "lucide-react";
import type { TurnResult } from "@/services/turn-service";
import type { Lang } from "@/core/domain/types";
import { displayCnr } from "@/core/cnr/cnr";
import { ui } from "@/core/i18n/ui";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/app/brand";
import { Button } from "@/components/ui/button";
import { Collapsible } from "@/components/app/chat/collapsible";

export type Msg = {
  id: number;
  who: "tareekh" | "you";
  text: string;
  lang: Lang;
  turn?: TurnResult;
  speech?: TurnResult["speech"];
  error?: { code: string; requestId?: string };
  /** Take keyboard focus when shown: the reply to a button pressed among the messages. */
  focus?: boolean;
};

export function Message({
  msg,
  isLatest,
  replayLabel,
  onReplay,
  onChoice,
  onConfirm,
  onSay,
  children,
}: {
  msg: Msg;
  isLatest: boolean;
  replayLabel: string;
  onReplay: () => void;
  onChoice: (o: { cnr: string; label: string }) => void;
  onConfirm: (yes: boolean) => void;
  onSay: (text: string, label?: string) => void;
  /** Shown under the newest reply: the case card. */
  children?: React.ReactNode;
}) {
  const self = useRef<HTMLDivElement>(null);
  const focus = msg.focus;
  // The button just pressed is gone with the old reply: focus moves to the new
  // one, so the next Tab starts here. Never taken from the text box.
  useEffect(() => {
    if (!focus) return;
    const active = document.activeElement;
    if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) return;
    self.current?.focus({ preventScroll: true });
  }, [focus]);

  if (msg.who === "you") {
    return (
      <p lang={msg.lang} className="enter ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm bg-secondary px-4 py-2.5 text-[1.02rem] leading-snug text-ink [overflow-wrap:anywhere]">
        {msg.text}
      </p>
    );
  }
  const t = msg.turn;
  const l = ui(msg.lang);
  return (
    <div ref={self} tabIndex={focus ? -1 : undefined} lang={msg.lang} className="enter flex gap-3 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
      <BrandMark className="mt-0.5 size-7 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className={cn("text-ink [overflow-wrap:anywhere]", isLatest ? "text-[1.12rem] leading-relaxed" : "text-[1rem] leading-relaxed text-ink/65", msg.error && "text-tareekh")}>{msg.text}</p>
        {msg.error?.requestId && <p className="tnum mt-1 text-xs text-muted-foreground">Ref {msg.error.requestId.slice(0, 8)}</p>}
        {t?.orderText && (
          <Collapsible label={l.photoWords} icon={<FileText aria-hidden />} className="mt-3">
            <p className="whitespace-pre-line">{t.orderText}</p>
          </Collapsible>
        )}
        {t?.confirm && <p className="tnum mt-1.5 text-sm text-muted-foreground">CNR {displayCnr(t.confirm.cnr)}</p>}
        {t?.confirm && isLatest && (
          <div className="mt-4 flex gap-2">
            <Button size="lg" onClick={() => onConfirm(true)} className="h-12 flex-1 rounded-lg text-base sm:flex-none sm:px-8">
              {l.yes}
            </Button>
            <Button size="lg" variant="outline" onClick={() => onConfirm(false)} className="h-12 rounded-lg px-7 text-base">
              {l.no}
            </Button>
          </div>
        )}
        {t?.options && isLatest && (
          <div className="mt-4 grid gap-2">
            {t.options.map((o, i) => (
              <button key={o.cnr} type="button" onClick={() => onChoice(o)} className="press flex min-h-14 items-center gap-3 rounded-xl border bg-card px-4 text-left font-medium text-ink hover:border-stamp/45">
                <span className="tnum grid size-8 shrink-0 place-items-center rounded-full bg-stamp-soft text-sm font-semibold text-stamp">{i + 1}</span>
                {o.label}
              </button>
            ))}
          </div>
        )}
        {t?.kind === "legal_help" && (
          <Button asChild size="lg" className="mt-4 h-12 rounded-lg bg-seal px-6 text-base text-seal-foreground hover:bg-seal/90">
            <a href="tel:15100">
              <Phone aria-hidden /> {l.callNow} <span className="tnum">15100</span>
            </a>
          </Button>
        )}
        {children}
        {(t || msg.speech) && isLatest && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={onReplay} className="press inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink">
              <Volume2 className="size-4" aria-hidden /> {replayLabel}
            </button>
          </div>
        )}
        {t?.followUps && isLatest && (
          <div className="mt-2 flex flex-wrap gap-2">
            {t.followUps.slice(0, 3).map((f) => (
              <button key={f.key} type="button" onClick={() => onSay(f.say, f.label)} className="press min-h-10 rounded-lg border bg-card px-3.5 py-1.5 text-sm font-medium text-ink/85 hover:border-stamp/40 hover:text-ink">
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
