"use client";

// Keeps an open page current without a reload. Every few seconds (while the
// tab is in view, and at once when it comes back) it asks whether anything
// that kind of page shows has changed; on a change the server parts are drawn
// again and the parts that load their own data are told (LIVE_EVENT).

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

export const LIVE_EVENT = "tareekh:live";
const EVERY_MS = 4000;

/** Runs fn whenever an open page should load its data again. */
export function onLive(fn: () => void): () => void {
  window.addEventListener(LIVE_EVENT, fn);
  return () => window.removeEventListener(LIVE_EVENT, fn);
}

/** Lists holding rows that glow when new (.arrive): marked once their first rows are drawn. */
function markLists() {
  for (const row of Array.from(document.querySelectorAll(".arrive"))) {
    const list = row.parentElement;
    if (list && list.dataset.live !== "on") list.dataset.live = "on";
  }
}

export function LiveRefresh({ scope }: { scope: "person" | "lawyer" | "console" }) {
  const router = useRouter();
  const last = useRef<string | null>(null);
  useEffect(() => {
    let alive = true;
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const res = await fetch(`/api/v1/live?scope=${scope}`, { cache: "no-store" });
        const b = res.ok ? ((await res.json()) as { v?: string }) : null;
        if (!alive || !b?.v) return;
        if (last.current !== null && last.current !== b.v) {
          router.refresh();
          window.dispatchEvent(new Event(LIVE_EVENT));
        }
        last.current = b.v;
        markLists();
      } catch {
        // Offline for a moment: the next check tries again.
      } finally {
        busy = false;
      }
    };
    void check();
    // After the first load has drawn, new rows glow as they arrive (.arrive):
    // their lists are marked, never the whole page (a change to <html> restyles
    // everything, and the mic, measuring the room just then, felt it).
    const settle = window.setTimeout(markLists, 2500);
    const timer = window.setInterval(check, EVERY_MS);
    const back = () => void check();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.clearTimeout(settle);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [router, scope]);
  return null;
}
