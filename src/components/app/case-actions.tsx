"use client";

// Case page actions: hear the summary, and set up reminders on WhatsApp or a
// phone call.

import { useEffect, useState } from "react";
import { Bell, Loader2, Send, Volume2 } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { speak, stopSpeaking } from "@/components/app/voice-io";
import { cn } from "@/lib/utils";
import { LINK_EVENT, sessionId, type LinkEventDetail } from "@/components/app/session";

/** Whether this browser is linked to Telegram, kept current as it links or unlinks. */
function useTelegramLinked(): boolean {
  const [linked, setLinked] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/v1/link", { headers: { "X-Session-Id": sessionId() } })
      .then((r) => (r.ok ? r.json() : { linked: false }))
      .then((s: { linked: boolean }) => live && setLinked(Boolean(s.linked)))
      .catch(() => undefined);
    const on = (e: Event) => setLinked((e as CustomEvent<LinkEventDetail>).detail.linked);
    window.addEventListener(LINK_EVENT, on);
    return () => {
      live = false;
      window.removeEventListener(LINK_EVENT, on);
    };
  }, []);
  return linked;
}

export function ListenButton({ text, lang, audioUrl }: { text: string; lang: Lang; audioUrl?: string }) {
  const [playing, setPlaying] = useState(false);
  const l = ui(lang);
  return (
    <button
      type="button"
      onClick={async () => {
        if (playing) {
          stopSpeaking();
          setPlaying(false);
          return;
        }
        setPlaying(true);
        await speak({ url: audioUrl, text, bcp47: LANGS[lang].bcp47 });
        setPlaying(false);
      }}
      className="press inline-flex h-12 items-center gap-2 rounded-full bg-stamp px-5 font-semibold text-white hover:bg-stamp/90"
    >
      <Volume2 className="size-5" aria-hidden /> {playing ? l.stop : l.replay}
    </button>
  );
}

export function RemindForm({ cnr, lang, disabled }: { cnr: string; lang: Lang; disabled?: boolean }) {
  const l = ui(lang);
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<"whatsapp" | "call">("whatsapp");
  const [family, setFamily] = useState(false);
  const [state, setState] = useState<{ kind: "idle" | "busy" | "ok" | "error"; message?: string }>({ kind: "idle" });
  const linked = useTelegramLinked();

  const submit = async (e: React.FormEvent, onTelegram = false) => {
    e.preventDefault();
    setState({ kind: "busy" });
    try {
      const res = await fetch(`/api/v1/cases/${cnr}/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(onTelegram ? { sessionId: sessionId(), channel: "telegram", lang } : { phone, channel, lang, relation: family ? "family" : "self" }),
      });
      const body = await res.json();
      if (!res.ok) setState({ kind: "error", message: body?.error?.message ?? "Could not set the reminder." });
      else setState({ kind: "ok", message: body.message });
    } catch {
      setState({ kind: "error", message: "Network error. Check your connection and try again." });
    }
  };

  if (state.kind === "ok") {
    return (
      <p className="enter flex items-center gap-2 rounded-2xl bg-seal-soft px-4 py-3 font-medium text-seal" role="status">
        <Bell className="size-4" aria-hidden /> {state.message}
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {linked && (
        <button
          type="button"
          disabled={disabled || state.kind === "busy"}
          onClick={(e) => void submit(e, true)}
          className="press inline-flex h-12 items-center gap-2 rounded-full bg-[#17679A] px-5 font-semibold text-white hover:bg-[#135a87] disabled:opacity-50"
        >
          <Send className="size-5" aria-hidden /> {l.remindTelegram}
        </button>
      )}
      <label className="label block text-sm text-muted-foreground" htmlFor="phone">
        {l.phonePrompt}
      </label>
      <div className="flex flex-wrap gap-2">
        <div className="flex h-12 min-w-[12rem] flex-1 items-center rounded-full bg-paper pl-4 ring-1 ring-border focus-within:ring-2 focus-within:ring-stamp">
          <span className="tnum text-muted-foreground">+91</span>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/[^\d ]/g, "").slice(0, 12))}
            placeholder={l.phonePlaceholder}
            className="tnum h-full min-w-0 flex-1 bg-transparent px-2 text-base outline-none focus-visible:outline-none"
            required
            disabled={disabled}
          />
        </div>
        <button type="submit" disabled={disabled || state.kind === "busy" || phone.replace(/\D/g, "").length < 10} className="press inline-flex h-12 items-center gap-2 rounded-full bg-stamp px-5 font-semibold text-white disabled:opacity-40">
          {state.kind === "busy" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Bell className="size-4" aria-hidden />}
          {l.remind}
        </button>
      </div>
      <div className="flex flex-wrap gap-2 text-sm" role="radiogroup" aria-label="Reminder channel">
        {(["whatsapp", "call"] as const).map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={channel === c}
            onClick={() => setChannel(c)}
            className={cn("press h-11 rounded-full px-4 font-medium ring-1", channel === c ? "bg-ink text-white ring-ink" : "bg-card text-ink ring-border hover:ring-ink/30")}
          >
            {c === "whatsapp" ? "WhatsApp" : "Phone call"}
          </button>
        ))}
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[0.95rem] text-ink" lang={lang}>
        <input type="checkbox" checked={family} onChange={(e) => setFamily(e.target.checked)} className="size-5 accent-stamp" />
        {l.forFamily}
      </label>
      {state.kind === "error" && (
        <p className="text-sm text-tareekh" role="alert">
          {state.message}
        </p>
      )}
    </form>
  );
}
