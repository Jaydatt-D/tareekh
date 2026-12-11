"use client";

// Recent structured logs from the server's in-memory ring buffer, refreshed
// every few seconds. Phone numbers and keys are already redacted server-side.

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Entry = { ts: string; level: "debug" | "info" | "warn" | "error"; msg: string; component?: string; requestId?: string; [k: string]: unknown };

const LEVELS = ["debug", "info", "warn", "error"] as const;

export function LogViewer() {
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("info");
  const [logs, setLogs] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/v1/console/logs?level=${level}&limit=150`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as { logs: Entry[] };
        if (!stop) {
          setLogs(body.logs);
          setError(null);
        }
      } catch (err) {
        if (!stop) setError(err instanceof Error ? err.message : "Could not load logs");
      }
    };
    load();
    const t = setInterval(load, 4000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [level]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1 border-b px-4 py-2" role="radiogroup" aria-label="Minimum level">
        {LEVELS.map((l) => (
          <button key={l} type="button" role="radio" aria-checked={level === l} onClick={() => setLevel(l)} className={cn("press h-8 rounded-md px-3 text-sm font-medium capitalize", level === l ? "bg-ink text-paper" : "text-ink/75 hover:bg-muted hover:text-ink")}>
            {l}
          </button>
        ))}
        {error && <span className="ml-auto text-[0.8125rem] text-tareekh">{error}</span>}
      </div>
      <ol className="max-h-[28rem] overflow-y-auto text-[0.8125rem]" tabIndex={0} aria-label="Log entries">
        {logs.length === 0 && <li className="px-4 py-6 text-center text-muted-foreground">No log entries at this level yet.</li>}
        {logs.map((e, i) => {
          const { ts, level: lv, msg, component, requestId, sessionId, ...rest } = e;
          const extra = Object.keys(rest).length ? JSON.stringify(rest) : "";
          return (
            <li key={`${ts}-${i}`} className="grid grid-cols-[4.5rem_3.25rem_1fr] gap-2 border-b px-4 py-1.5 last:border-0">
              <span className="tnum text-muted-foreground">{new Date(ts).toLocaleTimeString("en-IN", { hour12: false })}</span>
              <span className={cn("font-semibold uppercase", lv === "error" && "text-tareekh", lv === "warn" && "text-amber", lv === "info" && "text-stamp", lv === "debug" && "text-muted-foreground")}>{lv}</span>
              <span className="min-w-0 break-words">
                {component && <span className="text-muted-foreground">[{component}] </span>}
                {msg}
                {extra && <span className="text-muted-foreground"> {extra}</span>}
                {requestId && <span className="text-muted-foreground"> · {String(requestId).slice(0, 8)}</span>}
                {sessionId ? <span className="text-muted-foreground"> · #{String(sessionId)}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
