"use client";

// The console's live court check: look one case up from the live sources now
// and show which rung answered and how long it took.

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { btn, Tag } from "@/components/console/kit";
import { cn } from "@/lib/utils";

type Result = {
  cnr: string;
  found: boolean;
  provider: string | null;
  live: boolean;
  outdated: boolean;
  ms: number;
  tried: string[];
  liveConfigured: boolean;
  title: string | null;
  court: string | null;
  nextDate: string | null;
  disposed: boolean | null;
  hearings: number;
  orders: number;
  ordersWithText: number;
};

const secs = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

export function CourtCheck({ defaultCnr }: { defaultCnr: string }) {
  const [cnr, setCnr] = useState(defaultCnr);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/console/courts/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cnr }) });
      const body = await res.json().catch(() => null);
      if (!res.ok) setError(body?.error?.message ?? `Request failed (${res.status})`);
      else setResult(body as Result);
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <label className="min-w-0 flex-1">
          <span className="label mb-1 block text-ink2">CNR</span>
          <input
            value={cnr}
            onChange={(e) => setCnr(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16))}
            className="tnum h-9 w-full rounded-lg border border-rule bg-sheet px-3 font-mono text-[0.875rem]"
            aria-label="CNR to look up"
          />
        </label>
        <button type="submit" disabled={busy || cnr.length !== 16} className={cn(btn.forest, "disabled:opacity-60")}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          Look up live
        </button>
      </form>
      <p className="mt-2 text-[0.75rem] text-ink2">Skips the saved copy and asks the live sources in order. Uses one paid lookup.</p>
      {error && (
        <p className="mt-3 text-sm text-verm" role="alert">
          {error}
        </p>
      )}
      {result && (
        <dl className="mt-4 grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[0.875rem]" aria-live="polite">
          <dt className="text-ink2">Answered by</dt>
          <dd className="flex flex-wrap items-center gap-2">
            {result.provider ? <Tag tone={result.live ? "soft" : "marigold"}>{result.provider}</Tag> : <Tag tone="outline">nobody</Tag>}
            <span className="tnum text-ink2">{secs(result.ms)}</span>
            {result.outdated && <Tag tone="marigold">saved copy</Tag>}
          </dd>
          <dt className="text-ink2">Tried</dt>
          <dd className="font-mono text-[0.8125rem]">{result.tried.length ? result.tried.join(" → ") : result.liveConfigured ? "live sources skipped (breaker open)" : "no live source has a key"}</dd>
          {result.found ? (
            <>
              <dt className="text-ink2">Case</dt>
              <dd className="min-w-0 break-words">{result.title}</dd>
              <dt className="text-ink2">Court</dt>
              <dd className="min-w-0 break-words">{result.court}</dd>
              <dt className="text-ink2">Status</dt>
              <dd className="tnum">{result.disposed ? "Decided" : result.nextDate ? `Next date ${result.nextDate}` : "Pending, no next date"}</dd>
              <dt className="text-ink2">Record</dt>
              <dd className="tnum">
                {result.hearings} hearings · {result.orders} orders{result.ordersWithText ? ` (${result.ordersWithText} with text)` : ""}
              </dd>
            </>
          ) : (
            <>
              <dt className="text-ink2">Case</dt>
              <dd>Not found in any source</dd>
            </>
          )}
        </dl>
      )}
    </div>
  );
}
