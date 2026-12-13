"use client";

// Case pages readable offline (public/sw.js keeps the last ones opened), and
// the note that says so while the phone has no network.

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { WifiOff } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { UX_WORDS } from "@/core/i18n/ux-words";
import { useAppLang } from "@/components/app/app-nav";

const subscribe = (on: () => void) => {
  window.addEventListener("online", on);
  window.addEventListener("offline", on);
  return () => {
    window.removeEventListener("online", on);
    window.removeEventListener("offline", on);
  };
};

/** Registers the offline helper (in production builds only) and shows the offline note. */
export function OfflinePages() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  const offline = useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
  const lang = useAppLang();
  // Only the pages kept for offline say so; the chat has its own offline answers and note.
  const path = usePathname();
  const kept = path === "/cases" || path.startsWith("/case/");
  return offline && kept ? <OfflineNote lang={lang} /> : null;
}

function OfflineNote({ lang }: { lang: Lang }) {
  return (
    <p role="status" lang={lang} className="fixed inset-x-0 top-0 z-50 flex items-center gap-2 border-b border-marigold/40 bg-marigold-soft px-4 py-2.5 text-sm text-ink sm:px-6">
      <WifiOff className="size-4 shrink-0" aria-hidden /> {UX_WORDS[lang].offlineCopy}
    </p>
  );
}
