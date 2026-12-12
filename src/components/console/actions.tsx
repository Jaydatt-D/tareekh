"use client";

// Console buttons that call the console API and refresh the page.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { btn } from "@/components/console/kit";

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (url: string, init?: RequestInit, done = "Done") => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method: "POST", ...init });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const message = body?.error?.message ?? `Request failed (${res.status})`;
        setError(message);
        toast.error(message);
      } else toast.success(done);
      router.refresh();
    } catch {
      setError("Network error");
      toast.error("Network error");
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

/**
 * default/forest: solid forest. quiet/outline: bordered, for row actions.
 * ghost: forest words, no box. signal: marigold, for the one action that matters now.
 */
export function ActionButton({
  url,
  label,
  variant = "default",
  body,
  icon,
  className,
  done,
}: {
  url: string;
  label: string;
  variant?: "default" | "forest" | "quiet" | "outline" | "ghost" | "signal";
  body?: unknown;
  icon?: React.ReactNode;
  className?: string;
  done?: string;
}) {
  const { busy, error, run } = useAction();
  const look = variant === "quiet" || variant === "outline" ? btn.outline : variant === "ghost" ? btn.ghost : variant === "signal" ? btn.marigold : btn.forest;
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => run(url, body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined, done ?? `${label}: done`)}
        className={cn(look, "disabled:opacity-60", className)}
      >
        {busy ? <Loader2 className="animate-spin" aria-hidden /> : icon}
        {label}
      </button>
      {error && (
        <span className="text-xs text-verm" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}

/** Reloads the page's data every few minutes while it is open (the overview's "auto every 5 min"). */
export function AutoRefresh({ ms = 300_000 }: { ms?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, ms);
    return () => clearInterval(t);
  }, [ms, router]);
  return null;
}

export function ResolveAssist({ id, taken = false, contact }: { id: number; taken?: boolean; contact?: string }) {
  const { busy, error, run } = useAction();
  const [cnr, setCnr] = useState("");
  const [open, setOpen] = useState(taken);
  const post = (body: unknown, done: string) => run(`/api/v1/console/assist/${id}`, { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, done);
  if (!open)
    return (
      <div className="flex flex-wrap items-center justify-end gap-2">
        {contact && (
          <a href={`tel:${contact}`} className={btn.outline}>
            Call back
          </a>
        )}
        <button
          type="button"
          disabled={busy}
          className={cn(btn.forest, "disabled:opacity-60")}
          onClick={() => {
            setOpen(true);
            void post({ status: "open", note: "Taken by a volunteer" }, "It's yours");
          }}
        >
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          I&apos;ll take it
        </button>
        {error && <span className="w-full text-right text-xs text-verm">{error}</span>}
      </div>
    );
  return (
    <form
      className="enter flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void post({ status: "resolved", cnr: cnr || undefined }, "Resolved");
      }}
    >
      <Input
        value={cnr}
        onChange={(e) => setCnr(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16))}
        placeholder="CNR found on eCourts"
        aria-label="CNR"
        className="tnum h-9 w-48 rounded-lg border-rule bg-sheet font-mono"
      />
      <Button type="submit" disabled={busy} className={cn(btn.forest, "h-9")}>
        Resolve
      </Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => void post({ status: "closed" }, "Closed")} className={cn(btn.outline, "h-9")}>
        Close
      </Button>
      {contact && (
        <a href={`tel:${contact}`} className={btn.ghost}>
          Call back
        </a>
      )}
      {error && <span className="w-full text-xs text-verm">{error}</span>}
    </form>
  );
}

/** Sends each failed reminder again, one after another (the overview's "Retry both"). */
export function RetryAll({ ids, label }: { ids: number[]; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    setBusy(true);
    let ok = 0;
    for (const id of ids) {
      const res = await fetch(`/api/v1/console/outbox/${id}/send`, { method: "POST" }).catch(() => null);
      if (res?.ok) ok++;
    }
    if (ok === ids.length) toast.success(ok === 1 ? "Sent again" : `${ok} sent again`);
    else toast.error(`${ids.length - ok} of ${ids.length} still did not send`);
    setBusy(false);
    router.refresh();
  };
  return (
    <button type="button" disabled={busy} onClick={() => void retry()} className={cn(btn.forest, "disabled:opacity-60")}>
      {busy && <Loader2 className="animate-spin" aria-hidden />}
      {label}
    </button>
  );
}
