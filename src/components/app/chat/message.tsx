"use client";

// One line of the conversation. Tareekh's replies are a white card beside its
// mark: the answer, then anything to choose (Yes/No, a list, the case) inside
// the same card, so a reply reads as one thing. Listen and the follow-up
// questions sit just under it. The person's words are a navy bubble on the
// right. Only the newest reply keeps its buttons.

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
import { Dots } from "@/components/app/chat/typing";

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

/** Things under a reply come in one after another, 40ms apart. */
const stagger = (i: number) => ({ transitionDelay: `${i * 40}ms` });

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
  /** Shown inside the newest reply: the case card. */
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
    // A recording shows three dots until its words come back.
    const pending = msg.text === "…";
    return (
      <p
        lang={msg.lang}
        className="enter ml-auto w-fit max-w-[min(85%,34rem)] rounded-2xl rounded-br-md bg-board px-4 py-3 text-base leading-relaxed text-board-ink shadow-soft [overflow-wrap:anywhere]"
      >
        {pending ? (
          <>
            <Dots className="h-[1.6em] text-board-ink/80" />
            <span className="sr-only">…</span>
          </>
        ) : (
          msg.text
        )}
      </p>
    );
  }

  const t = msg.turn;
  const l = ui(msg.lang);
  const askYesNo = Boolean(t?.confirm && isLatest);
  const askChoice = Boolean(t?.options && isLatest);
  // A reply with something to do inside it takes the full width; a plain answer fits its words.
  const rich = askYesNo || askChoice || Boolean(children) || Boolean(t?.orderText) || t?.kind === "legal_help";
  const canListen = Boolean((t || msg.speech) && isLatest);
  const followUps = isLatest ? (t?.followUps?.slice(0, 3) ?? []) : [];

  return (
    <div ref={self} tabIndex={focus ? -1 : undefined} lang={msg.lang} className="enter flex items-start gap-3 rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
      <BrandMark className="size-8 shrink-0" />
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "max-w-full rounded-2xl rounded-tl-md border bg-card px-5 py-4 shadow-soft sm:px-6 sm:py-5",
            rich ? "w-full" : "w-fit",
            msg.error && "border-tareekh/30",
          )}
        >
          <p className={cn("max-w-[60ch] text-base leading-relaxed [overflow-wrap:anywhere]", isLatest ? "text-ink" : "text-ink/80", msg.error && "text-tareekh")}>{msg.text}</p>
          {msg.error?.requestId && <p className="tnum mt-1.5 text-xs text-muted-foreground">Ref {msg.error.requestId.slice(0, 8)}</p>}
          {/* The general-advice note: under the reply, small, as a footnote. */}
          {t?.footnote && (
            <p className="mt-3 max-w-[60ch] text-xs leading-snug text-muted-foreground">
              <span aria-hidden>* </span>
              {t.footnote}
            </p>
          )}
          {t?.orderText && (
            <Collapsible label={l.photoWords} icon={<FileText aria-hidden />} className="mt-4 bg-background">
              <p className="whitespace-pre-line">{t.orderText}</p>
            </Collapsible>
          )}
          {t?.confirm && <p className="tnum mt-2 text-sm text-muted-foreground">CNR {displayCnr(t.confirm.cnr)}</p>}
          {askYesNo && (
            <div className="mt-4 flex gap-2">
              <Button size="lg" onClick={() => onConfirm(true)} className="press h-12 flex-1 rounded-xl text-base sm:flex-none sm:px-8">
                {l.yes}
              </Button>
              <Button size="lg" variant="outline" onClick={() => onConfirm(false)} className="press h-12 rounded-xl px-7 text-base">
                {l.no}
              </Button>
            </div>
          )}
          {askChoice && (
            <div className="mt-4 grid gap-2">
              {t!.options!.map((o, i) => (
                <span key={o.cnr} className="enter block" style={stagger(i)}>
                  <button
                    type="button"
                    onClick={() => onChoice(o)}
                    className="press flex min-h-14 w-full items-center gap-3 rounded-xl border bg-background px-4 py-2 text-left text-base font-medium text-ink hover:border-stamp/45 hover:bg-card"
                  >
                    <span className="tnum grid size-8 shrink-0 place-items-center rounded-full bg-stamp-soft text-sm font-semibold text-stamp">{i + 1}</span>
                    {o.label}
                  </button>
                </span>
              ))}
            </div>
          )}
          {t?.kind === "legal_help" && (
            <Button asChild size="lg" className="mt-4 h-12 rounded-xl bg-seal px-6 text-base text-seal-foreground hover:bg-seal/90">
              <a href="tel:15100">
                <Phone aria-hidden /> {l.callNow} <span className="tnum">15100</span>
              </a>
            </Button>
          )}
          {children}
        </div>

        {(canListen || followUps.length > 0) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {canListen && (
              <span className="enter" style={stagger(0)}>
                <button
                  type="button"
                  onClick={onReplay}
                  className="press inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink"
                >
                  <Volume2 className="size-4" aria-hidden /> {replayLabel}
                </button>
              </span>
            )}
            {followUps.map((f, i) => (
              <span key={f.key} className="enter" style={stagger(i + 1)}>
                <button
                  type="button"
                  onClick={() => onSay(f.say, f.label)}
                  className="press min-h-10 rounded-full border bg-card px-4 py-1.5 text-sm font-medium text-ink/85 shadow-soft hover:border-stamp/40 hover:text-ink"
                >
                  {f.label}
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
