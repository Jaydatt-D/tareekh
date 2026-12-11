// The Resilience Ladder, drawn as rungs: for each capability, the providers
// in the order Tareekh tries them, and whether each is ready, missing its key,
// or temporarily switched off by its circuit breaker. The free floor is last.

import type { Capability, ProviderStatus } from "@/platform/registry";
import { cn } from "@/lib/utils";

const CAP_LABEL: Record<Capability, { title: string; why: string }> = {
  stt: { title: "Listening", why: "Speech to text" },
  tts: { title: "Speaking", why: "Text to speech" },
  llm: { title: "Understanding", why: "Messy speech, photos, plain explanations" },
  courts: { title: "Case records", why: "Court data by CNR" },
  messaging: { title: "Reminders", why: "WhatsApp and phone calls" },
};

const STATE: Record<ProviderStatus["state"], { label: string; cls: string }> = {
  ready: { label: "Ready", cls: "bg-seal-soft text-seal" },
  degraded: { label: "Recent errors", cls: "bg-amber-soft text-amber" },
  circuit_open: { label: "Paused (circuit open)", cls: "bg-tareekh/10 text-tareekh" },
  key_not_set: { label: "Key not set", cls: "bg-muted text-muted-foreground" },
};

export function LadderView({ ladder, compact = false }: { ladder: Record<Capability, ProviderStatus[]>; compact?: boolean }) {
  return (
    <div className={cn("grid grid-cols-1 gap-4", compact ? "md:grid-cols-2 xl:grid-cols-3" : "md:grid-cols-2")}>
      {(Object.keys(CAP_LABEL) as Capability[]).map((cap) => {
        const rungs = ladder[cap] ?? [];
        // In use: the first paid provider that is up; otherwise the free floor
        // (for case records that is the sample dataset; the saved copy only
        // stands in when a live source is down).
        const paid = rungs.findIndex((r) => !r.free && (r.state === "ready" || r.state === "degraded"));
        const activeIndex = paid >= 0 ? paid : cap === "courts" ? rungs.findIndex((r) => r.id === "sample") : rungs.findIndex((r) => r.free);
        return (
          <section key={cap} className="min-w-0 rounded-xl border bg-card p-4">
            <h3 className="font-semibold">{CAP_LABEL[cap].title}</h3>
            <p className="text-sm text-muted-foreground">{CAP_LABEL[cap].why}</p>
            <ol className="mt-3 space-y-1.5">
              {rungs.map((r, i) => (
                <li key={r.id} className={cn("flex items-center gap-3 rounded-lg border px-3 py-2", i === activeIndex && "border-stamp/50 bg-stamp-soft/60")}>
                  <span className="tnum grid size-6 shrink-0 place-items-center rounded-full bg-paper text-xs font-semibold text-muted-foreground">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {r.label}
                      {r.free && <span className="ml-1.5 text-xs font-normal text-muted-foreground">free floor</span>}
                    </span>
                    {!compact && r.state === "key_not_set" && r.keys.length > 0 && <span className="block truncate text-xs text-muted-foreground">{r.keys.join(", ")}</span>}
                    {r.lastError && r.state !== "key_not_set" && <span className="block truncate text-xs text-tareekh">{r.lastError}</span>}
                  </span>
                  {i === activeIndex ? (
                    <span className="rounded-md bg-stamp px-2 py-0.5 text-xs font-semibold text-stamp-foreground">In use</span>
                  ) : (
                    <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium", STATE[r.state].cls)}>{STATE[r.state].label}</span>
                  )}
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
