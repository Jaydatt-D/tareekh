"use client";

// Case page actions: hear the summary, and set up reminders on WhatsApp or a
// phone call.

import { useEffect, useRef, useState } from "react";
import { Bell, Loader2, Send, Volume2 } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { phrases } from "@/core/i18n/phrases";
import { speak, stopSpeaking, unlockAudio } from "@/components/app/voice-io";
import { cn } from "@/lib/utils";
import { SlideMarker } from "@/components/ui/slide-marker";
import {
  LINK_EVENT,
  sessionId,
  type LinkEventDetail,
} from "@/components/app/session";

/** Whether this browser is linked to Telegram, kept current as it links or unlinks. */
function useTelegramLinked(): boolean {
  const [linked, setLinked] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/v1/link", { headers: { "X-Session-Id": sessionId() } })
      .then((r) => (r.ok ? r.json() : { linked: false }))
      .then((s: { linked: boolean }) => live && setLinked(Boolean(s.linked)))
      .catch(() => undefined);
    const on = (e: Event) =>
      setLinked((e as CustomEvent<LinkEventDetail>).detail.linked);
    window.addEventListener(LINK_EVENT, on);
    return () => {
      live = false;
      window.removeEventListener(LINK_EVENT, on);
    };
  }, []);
  return linked;
}

export function ListenButton({
  text,
  lang,
  audioUrl,
  cnr,
  quiet,
}: {
  text: string;
  lang: Lang;
  audioUrl?: string;
  cnr?: string;
  /** A small outlined button, for a page's top bar. */
  quiet?: boolean;
}) {
  const [playing, setPlaying] = useState(false);
  // The phone would not play it without another tap: the label says so.
  const [blocked, setBlocked] = useState(false);
  // The clip, once made: asked for on the first tap, then reused.
  const [url, setUrl] = useState(audioUrl);
  // Each tap's number: Stop (or leaving the page) makes an older one give up.
  const run = useRef(0);
  const asking = useRef<AbortController | null>(null);
  const mine = useRef(false);
  const l = ui(lang);

  // Leaving the page stops what this button started, and the clip being made.
  useEffect(
    () => () => {
      run.current += 1;
      asking.current?.abort();
      if (mine.current) stopSpeaking();
    },
    [],
  );

  return (
    <button
      type="button"
      onClick={async () => {
        const me = ++run.current;
        if (playing) {
          asking.current?.abort();
          mine.current = false;
          stopSpeaking();
          setPlaying(false);
          return;
        }
        // Inside the tap: lets the clip play once it is ready, on iPhones too.
        unlockAudio();
        setPlaying(true);
        setBlocked(false);
        let clip = url;
        if (!clip && cnr) {
          const ctrl = new AbortController();
          asking.current = ctrl;
          const res = await fetch(`/api/v1/cases/${cnr}/speak`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lang }),
            signal: ctrl.signal,
          }).catch(() => null);
          const body = (await res?.json().catch(() => null)) as {
            url?: string | null;
          } | null;
          if (me !== run.current) return;
          asking.current = null;
          clip = body?.url ?? undefined;
          setUrl(clip);
        }
        // No clip (no paid voice, or it failed): the browser's own voice.
        mine.current = true;
        const spoken = await speak({
          url: clip,
          text,
          bcp47: LANGS[lang].bcp47,
        });
        if (me !== run.current) return;
        mine.current = false;
        setPlaying(false);
        setBlocked(spoken === "blocked");
      }}
      className={
        quiet
          ? "press inline-flex h-10 items-center gap-2 rounded-lg border bg-sheet px-3.5 text-sm font-medium text-ink hover:bg-ledger print:hidden"
          : "press inline-flex h-11 items-center gap-2 rounded-lg bg-stamp px-5 font-semibold text-stamp-foreground hover:bg-stamp/90"
      }
    >
      <Volume2 className={quiet ? "size-4" : "size-5"} aria-hidden />{" "}
      {playing ? l.stop : blocked ? l.tapToListen : l.replay}
    </button>
  );
}

export function RemindForm({
  cnr,
  lang,
  disabled,
}: {
  cnr: string;
  lang: Lang;
  disabled?: boolean;
}) {
  const l = ui(lang);
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<"whatsapp" | "call">("whatsapp");
  const [family, setFamily] = useState(false);
  const [state, setState] = useState<{
    kind: "idle" | "busy" | "ok" | "error";
    message?: string;
  }>({ kind: "idle" });
  const linked = useTelegramLinked();

  const submit = async (e: React.FormEvent, onTelegram = false) => {
    e.preventDefault();
    setState({ kind: "busy" });
    try {
      const res = await fetch(`/api/v1/cases/${cnr}/subscribe`, {
        method: "POST",
        // Whose reminder it is: it follows their own updates to the case.
        headers: { "Content-Type": "application/json", "X-Session-Id": sessionId() },
        body: JSON.stringify(
          onTelegram
            ? { sessionId: sessionId(), channel: "telegram", lang }
            : { phone, channel, lang, relation: family ? "family" : "self" },
        ),
      });
      const body = await res.json();
      if (!res.ok) {
        // The server's message is English; the person sees their own language.
        const code = body?.error?.code;
        const p = phrases(lang);
        setState({
          kind: "error",
          message:
            code === "RATE_LIMITED"
              ? p.rateLimited
              : code === "INVALID_INPUT" && !onTelegram
                ? p.badPhone
                : p.error,
        });
      } else setState({ kind: "ok", message: body.message });
    } catch {
      setState({ kind: "error", message: l.offline });
    }
  };

  if (state.kind === "ok") {
    return (
      <p
        className="enter flex items-center gap-2 rounded-lg bg-seal-soft px-4 py-3 font-medium text-seal"
        role="status"
      >
        <Bell className="size-4" aria-hidden /> {state.message}
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {linked && (
        <>
          <button
            type="button"
            disabled={disabled || state.kind === "busy"}
            onClick={(e) => void submit(e, true)}
            className="press inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            <Send className="size-4" aria-hidden /> {l.remindTelegram}
          </button>
          <div
            className="flex items-center gap-3 text-xs text-muted-foreground"
            aria-hidden
          >
            <span className="h-px flex-1 bg-border" />
            {l.phonePrompt}
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
      <div
        className="relative grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-sm"
        role="radiogroup"
        aria-label={l.remindBy}
      >
        <SlideMarker match='[aria-checked="true"]' className="rounded-md bg-card shadow-soft" />
        {(["whatsapp", "call"] as const).map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={channel === c}
            onClick={() => setChannel(c)}
            className={cn(
              "press relative z-[1] h-9 rounded-md px-3 font-medium",
              channel === c
                ? "text-ink"
                : "text-muted-foreground hover:bg-ink/5 hover:text-ink",
            )}
          >
            {c === "whatsapp" ? "WhatsApp" : l.phoneCall}
          </button>
        ))}
      </div>
      <div>
        <label
          className={cn(
            "mb-1.5 block text-sm font-medium text-ink/80",
            linked && "sr-only",
          )}
          htmlFor="phone"
        >
          {l.phonePrompt}
        </label>
        <div className="flex h-12 items-center rounded-lg border border-input bg-card pr-3 pl-4 focus-within:border-stamp focus-within:ring-3 focus-within:ring-stamp/15">
          <span className="tnum text-muted-foreground">+91</span>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            value={phone}
            onChange={(e) =>
              setPhone(e.target.value.replace(/[^\d ]/g, "").slice(0, 12))
            }
            placeholder={l.phonePlaceholder}
            className="tnum h-full min-w-0 flex-1 bg-transparent px-2 text-base outline-none focus-visible:outline-none"
            required
            disabled={disabled}
          />
        </div>
        <button
          type="submit"
          disabled={
            disabled ||
            state.kind === "busy" ||
            phone.replace(/\D/g, "").length < 10
          }
          className="press mt-2 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-stamp px-4 text-sm font-semibold text-stamp-foreground hover:bg-stamp/90 disabled:opacity-40"
        >
          {state.kind === "busy" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Bell className="size-4" aria-hidden />
          )}
          {l.remind}
        </button>
      </div>
      <label
        className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-[0.95rem] text-ink"
        lang={lang}
      >
        <input
          type="checkbox"
          checked={family}
          onChange={(e) => setFamily(e.target.checked)}
          className="size-5 rounded accent-stamp"
        />
        {l.forFamily}
      </label>
      {state.kind === "error" && (
        <p
          className="rounded-xl bg-tareekh/10 px-3 py-2 text-sm text-tareekh"
          role="alert"
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
