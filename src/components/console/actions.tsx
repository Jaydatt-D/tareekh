"use client";

// Console buttons that call the console API and refresh the page.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (url: string, init?: RequestInit) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method: "POST", ...init });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error?.message ?? `Request failed (${res.status})`);
      }
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function ActionButton({ url, label, variant = "default", body }: { url: string; label: string; variant?: "default" | "quiet"; body?: unknown }) {
  const { busy, error, run } = useAction();
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => run(url, body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined)}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold disabled:opacity-50",
          variant === "default" ? "bg-stamp text-white hover:bg-stamp/90" : "border bg-white text-ink hover:bg-muted",
        )}
      >
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {label}
      </button>
      {error && <span className="text-xs text-tareekh">{error}</span>}
    </span>
  );
}

export function ResolveAssist({ id }: { id: number }) {
  const { busy, error, run } = useAction();
  const [cnr, setCnr] = useState("");
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(`/api/v1/console/assist/${id}`, { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "resolved", cnr: cnr || undefined }) });
      }}
    >
      <input
        value={cnr}
        onChange={(e) => setCnr(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16))}
        placeholder="CNR found on eCourts"
        aria-label="CNR"
        className="tnum h-9 w-48 rounded-lg border px-2.5 text-sm outline-none focus:border-stamp"
      />
      <button type="submit" disabled={busy} className="h-9 rounded-lg bg-seal px-3 text-sm font-semibold text-white disabled:opacity-50">
        Resolve
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => run(`/api/v1/console/assist/${id}`, { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "closed" }) })}
        className="h-9 rounded-lg border px-3 text-sm font-medium"
      >
        Close
      </button>
      {error && <span className="w-full text-xs text-tareekh">{error}</span>}
    </form>
  );
}
