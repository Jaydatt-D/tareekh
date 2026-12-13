"use client";

// One line of the conversation, as a page of the diary. The newest answer is
// set large in the serif beside Tareekh's seal, with anything to choose
// (Yes/No, a list, the case) right under it, so a reply reads as one thing.
// Older answers drop to the body size. Listen and the follow-up questions sit
// just under it. The person's words are a ledger slip on the right. Only the
// newest reply keeps its buttons.

import { useEffect, useRef } from "react";
import { Bell, BookOpen, CalendarDays, Check, FileText, Gavel, HelpCircle, History, LifeBuoy, ListChecks, MessageCircle, Phone, Route, Search, UserRound, Volume2, X, type LucideIcon } from "lucide-react";

/** A picture beside each suggested question, for people who read slowly. */
const CHIP_ICON: Record<string, LucideIcon> = {
  next: CalendarDays,
  next_step: Route,
  journey: Route,
  last: History,
  hearing_history: History,
  latest_order: FileText,
  earlier_orders: FileText,
  paper_order_text: FileText,
  decision: Gavel,
  judge: Gavel,
  lawyer: UserRound,
  remind: Bell,
  legal_help: LifeBuoy,
  find_case: Search,
  findCase: Search,
  can_do: ListChecks,
  canDo: ListChecks,
  about: BookOpen,
  acts: BookOpen,
  yes: Check,
  no: X,
};
const chipIcon = (key: string): LucideIcon => CHIP_ICON[key] ?? (key.startsWith("paper_") ? FileText : key.includes("help") ? HelpCircle : MessageCircle);
import type { TurnResult } from "@/services/turn-service";
import type { Lang } from "@/core/domain/types";
import { displayCnr } from "@/core/cnr/cnr";
import { ui } from "@/core/i18n/ui";
import { ASK } from "@/core/i18n/ask-words";
import { fallbackNote } from "@/core/i18n/fallback-words";
import { LANGS } from "@/core/i18n/languages";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/app/brand";
import { Button } from "@/components/ui/button";
import { Collapsible } from "@/components/app/chat/collapsible";
import { Dots } from "@/components/app/chat/typing";
import { SourceStamp } from "@/components/app/source-stamp";
import { TelegramLink } from "@/components/app/telegram-link";

/** 10:42, in India's time and the person's own way of writing it. */
function timeOf(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(LANGS[lang].bcp47, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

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
  /** When it was said (the person's own words), for the "You said · 10:42" line. */
  at?: string;
  /** A photo they sent: shown as the picture itself, not as words. */
  image?: string;
};

/** The answer, then the rest: the first sentence is the point of the reply. */
export function leadAndRest(text: string): { lead: string; rest: string } {
  const m = /^(.+?[.?!।॥])(\s+)(\S[\s\S]*)$/u.exec(text.trim());
  // A short first bit ("Done.") is not the point on its own: keep the reply whole.
  return m && m[1].length >= 25 ? { lead: m[1], rest: m[3] } : { lead: text.trim(), rest: "" };
}

/** Dates, numbers to call, CNRs: what to take away, in bold. */
const KEY = /(\b(?:[0-3]?\d)\s+[\p{L}\p{M}]+\.?(?:,?\s+\d{4})?|\b\d{4,}\b|\b[A-Z]{4}\d{12}\b)/gu;
export function Highlight({ text }: { text: string }) {
  const parts = text.split(KEY);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-semibold text-ink">
            {p}
          </strong>
        ) : (
          p
        ),
      )}
    </>
  );
}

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
    if (msg.image)
      return (
        <figure lang={msg.lang} className="enter ml-auto w-fit max-w-[min(85%,22rem)]">
          <a href={msg.image} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl rounded-br-md border border-rule bg-ledger focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none">
            {/* A local photo (blob URL): next/image can't optimise it. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={msg.image} alt={msg.text} className="block max-h-[26rem] w-auto max-w-full object-contain" />
          </a>
          <figcaption className="label tnum mt-1.5 text-right text-ink2" suppressHydrationWarning>
            {[ui(msg.lang).youSaid, msg.at && timeOf(msg.at, msg.lang)].filter(Boolean).join(" · ")}
          </figcaption>
        </figure>
      );
    return (
      <p
        lang={msg.lang}
        className="enter ml-auto w-fit max-w-[min(85%,34rem)] rounded-2xl rounded-br-md bg-ledger px-4 py-3 text-base leading-relaxed text-ink [overflow-wrap:anywhere] sm:text-[1.0625rem]"
      >
        {pending ? (
          <>
            <Dots className="h-[1.6em] text-ink2" />
            <span className="sr-only">…</span>
          </>
        ) : (
          <>
            <span className="label tnum mb-1 block" suppressHydrationWarning>
              {[ui(msg.lang).youSaid, msg.at && timeOf(msg.at, msg.lang), LANGS[msg.lang].native].filter(Boolean).join(" · ")}
            </span>
            {msg.text}
          </>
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
  // A backup answered: a quiet line, so a fallback can be seen happen.
  const backup = isLatest ? fallbackNote(t?.meta?.fallbacks, msg.lang) : null;

  return (
    <div ref={self} tabIndex={focus ? -1 : undefined} lang={msg.lang} className="enter flex items-start gap-3 rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
      <BrandMark className={cn("shrink-0", isLatest ? "mt-1 size-9" : "size-8")} />
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "max-w-full pt-0.5",
            rich ? "w-full" : "w-fit",
            msg.error && "rounded-xl border border-verm/30 bg-verm-soft/50 px-4 py-3",
          )}
        >
          <p
            className={cn(
              "[overflow-wrap:anywhere]",
              isLatest && !msg.error
                ? "display max-w-[26ch] text-[1.75rem] leading-[1.12] text-ink text-pretty sm:text-[2.125rem]"
                : "max-w-[60ch] text-base leading-relaxed text-ink/80",
              msg.error && "text-verm",
            )}
          >
            {isLatest && !msg.error ? leadAndRest(msg.text).lead : <Highlight text={msg.text} />}
          </p>
          {isLatest && !msg.error && leadAndRest(msg.text).rest && (
            <p className="mt-3 max-w-[60ch] text-[1.0625rem] leading-relaxed text-ink/85 [overflow-wrap:anywhere]">
              <Highlight text={leadAndRest(msg.text).rest} />
            </p>
          )}
          {msg.error?.requestId && <p className="tnum mt-1.5 text-xs text-muted-foreground">Ref {msg.error.requestId.slice(0, 8)}</p>}
          {/* The general-advice note: under the reply, small, as a footnote. */}
          {t?.footnote && (
            <p className="mt-3 max-w-[60ch] text-xs leading-snug text-muted-foreground">
              <span aria-hidden>* </span>
              {t.footnote}
            </p>
          )}
          {t?.orderText && (
            <Collapsible label={l.photoWords} icon={<FileText aria-hidden />} className="mt-4 bg-sheet">
              <p className="whitespace-pre-line">{t.orderText}</p>
            </Collapsible>
          )}
          {t?.confirm && <p className="label tnum mt-3">CNR {displayCnr(t.confirm.cnr)}</p>}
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
                    className="press flex min-h-14 w-full items-center gap-3 rounded-xl border bg-sheet px-4 py-2 text-left text-base font-medium text-ink hover:border-forest/45"
                  >
                    <span className="tnum grid size-8 shrink-0 place-items-center rounded-full bg-forest-soft font-mono text-sm text-forest">{i + 1}</span>
                    {o.label}
                  </button>
                </span>
              ))}
            </div>
          )}
          {/* Reminders come on Telegram: the link (QR on a computer, one tap on a phone), only on the newest reply. */}
          {t?.connectTelegram && isLatest && (
            <div className="enter mt-4 rounded-xl border bg-sheet p-4">
              <TelegramLink lang={msg.lang} cnr={t.card?.cnr} />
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

        {isLatest && t?.card && (
          <SourceStamp kind={t.card.source.kind} observedAt={t.card.source.observedAt} bcp47={LANGS[msg.lang].bcp47} outdated={t.card.outdated} labels={l} className="mt-3" />
        )}
        {backup && (
          <p className="label mt-2 flex items-center gap-1.5 text-ink2" title={backup.detail || undefined} data-testid="fallback-note">
            <span aria-hidden>↻</span>
            {backup.text}
            {backup.detail && <span className="sr-only"> ({backup.detail})</span>}
          </p>
        )}
        {(canListen || followUps.length > 0) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {canListen && (
              <span className="enter" style={stagger(0)}>
                <button
                  type="button"
                  onClick={onReplay}
                  className="press inline-flex h-10 items-center gap-1.5 rounded-lg border bg-sheet px-3.5 text-sm font-medium text-ink hover:border-forest/40"
                >
                  <Volume2 className="size-4" aria-hidden /> {replayLabel}
                </button>
              </span>
            )}
            {isLatest && t?.card?.next && !t.card.disposed && (
              // Wide screens: the case preview with its own Remind button is in the side panel.
              <span className="enter hidden min-[1400px]:inline" style={stagger(1)}>
                <button
                  type="button"
                  onClick={() => onSay(l.remind)}
                  className="press inline-flex h-10 items-center gap-1.5 rounded-lg border bg-sheet px-3.5 text-sm font-medium text-ink hover:border-forest/40"
                >
                  <Bell className="size-4" aria-hidden /> {l.remind}
                </button>
              </span>
            )}
            {followUps.length > 0 && (
              <span className="label basis-full pt-2 sm:basis-auto sm:pt-0 sm:pl-1">{ASK[msg.lang].followUp}</span>
            )}
            {followUps.map((f, i) => (
              <span key={f.key} className="enter" style={stagger(i + 1)}>
                <button
                  type="button"
                  onClick={() => onSay(f.say, f.label)}
                  className="press inline-flex min-h-10 items-center gap-1.5 rounded-full border border-rule bg-transparent px-4 py-1.5 text-sm text-ink/90 hover:border-forest/45 hover:bg-sheet hover:text-ink"
                >
                  {(() => {
                    const Icon = chipIcon(f.key);
                    return <Icon className="size-4 shrink-0 text-forest" aria-hidden />;
                  })()}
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
