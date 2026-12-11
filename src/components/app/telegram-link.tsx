"use client";

// Continue on Telegram: one tap on a phone (a t.me link), a QR code to scan
// from a computer, or a 6-digit code to send the bot. When a chat says yes
// to the code, this asks once more, naming that Telegram account: whoever
// glimpsed the code can't link without the person at this screen. Once
// linked, both share one conversation and one case file, and this shows
// Disconnect.

import { useCallback, useEffect, useMemo, useState } from "react";
import qrcode from "qrcode-generator";
import { Send } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { ui } from "@/core/i18n/ui";
import {
  announceLink,
  LINK_EVENT,
  sessionId,
  type LinkEventDetail,
} from "@/components/app/session";

type Code = { digits: string; bot: string; botUrl: string; expiresAt: string };
type Status = { linked: boolean; bot?: string; pending?: { name: string } };
type State =
  | { kind: "loading" }
  | { kind: "off" }
  | { kind: "linked" }
  | { kind: "confirm"; name: string }
  | { kind: "unlinked"; code?: Code };

/** How often the app looks for a chat's yes while a code is on screen. */
const WATCH_MS = 3_000;

const status = (): Promise<Status> =>
  fetch("/api/v1/link", { headers: { "X-Session-Id": sessionId() } }).then(
    (r) => (r.ok ? r.json() : { linked: false }),
  );

/** framed: in its own card with a heading, shown only when the bot is set up. */
export function TelegramLink({
  cnr,
  lang,
  framed,
}: {
  cnr?: string;
  lang: Lang;
  framed?: boolean;
}) {
  const body = <LinkBody cnr={cnr} lang={lang} />;
  return framed ? <Frame>{body}</Frame> : body;
}

function Frame({ children }: { children: React.ReactNode }) {
  // The card disappears with its contents when Telegram isn't set up.
  return (
    <section
      className="rounded-xl border bg-card p-5 shadow-soft empty:hidden has-[>div:empty]:hidden"
      aria-label="Telegram"
    >
      <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
        <Send className="size-[1.05rem]" aria-hidden /> Telegram
      </h2>
      <div>{children}</div>
    </section>
  );
}

function LinkBody({ cnr, lang }: { cnr?: string; lang: Lang }) {
  const l = ui(lang);
  const [state, setState] = useState<State>({ kind: "loading" });

  const newCode = useCallback(async () => {
    const res = await fetch("/api/v1/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: sessionId(), cnr }),
    });
    if (!res.ok)
      return setState({ kind: res.status === 404 ? "off" : "unlinked" });
    const code = (await res.json()) as Code;
    setState({ kind: "unlinked", code });
  }, [cnr]);

  useEffect(() => {
    let live = true;
    status()
      .then((s) => {
        if (!live) return;
        if (s.linked) setState({ kind: "linked" });
        else if (s.pending) setState({ kind: "confirm", name: s.pending.name });
        // No code until the person taps: a screenshot of the page carries none.
        else setState({ kind: s.bot ? "unlinked" : "off" });
      })
      .catch(() => live && setState({ kind: "off" }));
    const onLink = (e: Event) => {
      const linked = (e as CustomEvent<LinkEventDetail>).detail.linked;
      if (linked) setState({ kind: "linked" });
    };
    window.addEventListener(LINK_EVENT, onLink);
    return () => {
      live = false;
      window.removeEventListener(LINK_EVENT, onLink);
    };
  }, []);

  // A code lasts 10 minutes: after that, back to the button for a fresh one.
  const expiresAt =
    state.kind === "unlinked" ? state.code?.expiresAt : undefined;
  useEffect(() => {
    if (!expiresAt) return;
    const t = setTimeout(
      () => setState({ kind: "unlinked" }),
      Math.max(0, new Date(expiresAt).getTime() - Date.now()),
    );
    return () => clearTimeout(t);
  }, [expiresAt]);

  // While a code is on screen, watch for a chat that said yes to it.
  const watching = state.kind === "unlinked" && Boolean(state.code);
  useEffect(() => {
    if (!watching) return;
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void status()
        .then((s) => {
          if (s.linked) setState({ kind: "linked" });
          else if (s.pending)
            setState({ kind: "confirm", name: s.pending.name });
        })
        .catch(() => undefined);
    }, WATCH_MS);
    return () => clearInterval(t);
  }, [watching]);

  const answer = async (yes: boolean) => {
    const res = await fetch("/api/v1/link/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: sessionId(), yes }),
    }).catch(() => null);
    const linked = yes && Boolean(res?.ok);
    if (linked) announceLink(true);
    setState(linked ? { kind: "linked" } : { kind: "unlinked" });
  };

  if (state.kind === "loading" || state.kind === "off") return null;

  if (state.kind === "confirm") {
    return (
      <div className="space-y-3" role="alert">
        <p className="font-medium text-ink">
          {l.tgConfirmAsk.replace("{name}", state.name)}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void answer(true)}
            className="press inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Send className="size-4" aria-hidden /> {l.tgClaimYes}
          </button>
          <button
            type="button"
            onClick={() => void answer(false)}
            className="press inline-flex h-11 items-center rounded-lg px-5 font-semibold text-muted-foreground ring-1 ring-border hover:text-tareekh"
          >
            {l.no}
          </button>
        </div>
      </div>
    );
  }

  if (state.kind === "linked") {
    return (
      <p
        className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium text-seal"
        role="status"
      >
        <span>{l.tgLinked}</span>
        <button
          type="button"
          onClick={async () => {
            await fetch("/api/v1/link", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sessionId: sessionId() }),
            });
            announceLink(false);
            setState({ kind: "unlinked" });
          }}
          className="press inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-muted-foreground underline underline-offset-4 hover:text-tareekh"
        >
          {l.tgDisconnect}
        </button>
      </p>
    );
  }

  const code = state.code;
  if (!code) {
    return (
      <button
        type="button"
        onClick={() => void newCode()}
        className="press inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90"
      >
        <Send className="size-4" aria-hidden /> {l.tgContinue}
      </button>
    );
  }
  return (
    <div className="flex items-start gap-5">
      <div className="min-w-0 flex-1 space-y-3">
        <a
          href={code.botUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="press inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <Send className="size-4" aria-hidden /> {l.tgContinue}
        </a>
        <p className="text-sm text-muted-foreground">
          {l.tgCode.replace("{bot}", code.bot)}{" "}
          {/* One unbroken number, as the bot expects; spaced by letter-spacing only, so a copy has no space. */}
          <span className="tnum font-semibold tracking-[0.15em] whitespace-nowrap text-ink">
            {code.digits}
          </span>
          <span className="block">{l.tgCodeHint}</span>
        </p>
      </div>
      <Qr text={code.botUrl} />
    </div>
  );
}

/** A QR code drawn here, from the link itself: nothing is sent anywhere. Shown on wider screens. */
function Qr({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (qr.isDark(r, c)) d += `M${c + 2} ${r + 2}h1v1h-1z`;
    return { size: n + 4, path: d };
  }, [text]);
  return (
    <svg
      data-testid="tg-qr"
      viewBox={`0 0 ${size} ${size}`}
      className="hidden size-28 shrink-0 rounded-xl bg-white sm:block"
      role="img"
      aria-label="QR code for Telegram"
      shapeRendering="crispEdges"
    >
      <path d={path} fill="#1a1a1a" />
    </svg>
  );
}
