"use client";

import { CircleCheck, CircleDashed, Gauge } from "lucide-react";
import type { KeyStatus } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

type Row = { ok?: boolean; name: string; role: string; fallback?: string };

export function ServiceStatus({ keys, browserStt, lastMs }: { keys: KeyStatus | null; browserStt: boolean; lastMs?: number }) {
  const rows: Row[] = [
    { ok: keys?.wispr, name: "Wispr Flow", role: "Speech to text", fallback: browserStt ? "browser speech" : "type or use demo lines" },
    { ok: keys?.elevenlabs, name: "ElevenLabs", role: "Voice replies", fallback: "browser voice" },
    { ok: keys?.anthropic, name: "Claude", role: "Understanding", fallback: "built-in rules" },
    { ok: keys?.twilio, name: "Twilio", role: "WhatsApp & calls" },
    { ok: keys?.ecourtsLive, name: "eCourts", role: "Live case data", fallback: "sample cases" },
  ];
  const on = rows.filter((r) => r.ok).length;
  const allOn = on === rows.length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 rounded-full bg-card/70" aria-label="Service status">
          <span className={cn("size-2 rounded-full", allOn ? "bg-success" : on > 0 ? "bg-saffron" : "bg-muted-foreground/50")} />
          <span className="hidden sm:inline">{allOn ? "All services live" : "Demo mode"}</span>
          <span className="text-muted-foreground">
            {on}/{rows.length}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="p-4 pb-3">
          <p className="text-sm font-medium">Services</p>
          <p className="text-xs text-muted-foreground">Everything works without keys. Missing keys fall back to built-in options.</p>
        </div>
        <Separator />
        <ul className="divide-y divide-border/70">
          {rows.map((r) => (
            <li key={r.name} className="flex items-start gap-3 px-4 py-2.5">
              {r.ok ? (
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
              ) : (
                <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium">{r.name}</span>
                  <span className="text-xs text-muted-foreground">{r.role}</span>
                </div>
                {!r.ok && (
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground/80">key not set</span>
                    {r.fallback ? ` · using ${r.fallback}` : ""}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
        {lastMs !== undefined && (
          <>
            <Separator />
            <p className="flex items-center gap-2 px-4 py-2.5 text-xs text-muted-foreground">
              <Gauge className="size-3.5" aria-hidden /> Last reply took {(lastMs / 1000).toFixed(1)} s
            </p>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
