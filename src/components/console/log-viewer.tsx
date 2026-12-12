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
    <div className="overflow-hidden rounded-2xl bg-[#17201b] text-[#f3efe6] ring-1 ring-rule">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#f3efe6]/10 px-4 py-2.5">
        <h2 className="mr-auto flex items-center gap-2 text-[0.9375rem] font-semibold">
          <span className="live-dot size-1.5 rounded-full bg-[#f0b43c] text-[#f0b43c]" aria-hidden />
          Logs
        </h2>
        <div className="flex items-center gap-0.5 rounded-lg bg-[#f3efe6]/10 p-0.5" role="radiogroup" aria-label="Minimum level">
          {LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={level === l}
              onClick={() => setLevel(l)}
              className={cn("press h-7 rounded-md px-2.5 font-mono text-[0.6875rem] tracking-[0.06em] uppercase transition-colors duration-200", level === l ? "bg-[#f3efe6] text-[#17201b]" : "text-[#f3efe6]/70 hover:text-[#f3efe6]")}
            >
              {l === "debug" ? "All" : l}
            </button>
          ))}
        </div>
        {error && <span className="w-full text-[0.8125rem] text-[#f0b43c]">{error}</span>}
      </div>
      <ol className="max-h-[28rem] overflow-y-auto font-mono text-[0.75rem] leading-5" tabIndex={0} aria-label="Log entries">
        {logs.length === 0 && <li className="px-4 py-6 text-center text-[#f3efe6]/60">No log entries at this level yet.</li>}
        {logs.map((e, i) => {
          const { ts, level: lv, msg, component, requestId, sessionId, ...rest } = e;
          const extra = Object.keys(rest).length ? JSON.stringify(rest) : "";
          return (
            <li key={`${ts}-${i}`} className="grid grid-cols-[4.5rem_3.25rem_1fr] gap-2 border-b border-[#f3efe6]/5 px-4 py-1.5 last:border-0">
              <span className="tnum text-[#f3efe6]/50">{new Date(ts).toLocaleTimeString("en-IN", { hour12: false })}</span>
              <span className={cn("uppercase", lv === "error" && "text-[#ff8a75]", lv === "warn" && "text-[#f0b43c]", lv === "info" && "text-[#9fd3b4]", lv === "debug" && "text-[#f3efe6]/50")}>{lv}</span>
              <span className="min-w-0 break-words text-[#f3efe6]/90">
                {component && <span className="text-[#f3efe6]/50">[{component}] </span>}
                {msg}
                {extra && <span className="text-[#f3efe6]/50"> {extra}</span>}
                {requestId && <span className="text-[#f3efe6]/50"> · {String(requestId).slice(0, 8)}</span>}
                {sessionId ? <span className="text-[#f3efe6]/50"> · #{String(sessionId)}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
