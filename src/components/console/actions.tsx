"use client";

// Console buttons that call the console API and refresh the page.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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

export function ActionButton({ url, label, variant = "default", body }: { url: string; label: string; variant?: "default" | "quiet"; body?: unknown }) {
  const { busy, error, run } = useAction();
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        disabled={busy}
        variant={variant === "default" ? "default" : "outline"}
        onClick={() => run(url, body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined, `${label}: done`)}
        className="h-9 rounded-lg"
      >
        {busy && <Loader2 className="animate-spin" aria-hidden />}
        {label}
      </Button>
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
        run(`/api/v1/console/assist/${id}`, { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "resolved", cnr: cnr || undefined }) }, "Resolved");
      }}
    >
      <Input
        value={cnr}
        onChange={(e) => setCnr(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16))}
        placeholder="CNR found on eCourts"
        aria-label="CNR"
        className="tnum h-9 w-48 rounded-lg"
      />
      <Button type="submit" disabled={busy} className="h-9 rounded-lg bg-seal text-seal-foreground hover:bg-seal/90">
        Resolve
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() => run(`/api/v1/console/assist/${id}`, { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "closed" }) }, "Closed")}
        className="h-9 rounded-lg"
      >
        Close
      </Button>
      {error && <span className="w-full text-xs text-tareekh">{error}</span>}
    </form>
  );
}
