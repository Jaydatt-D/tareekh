"use client";

// The case page's top bar buttons (the Docket's DL04): send the case to
// family, and jump to the reminder form in the case file.

import { Bell, Send } from "lucide-react";
import { toast } from "sonner";
import type { Lang } from "@/core/domain/types";
import { ui } from "@/core/i18n/ui";
import { CASE_PAGE } from "@/core/i18n/case-page";

/** The event the case workspace listens for to open its case file tab. */
export const OPEN_FILE_EVENT = "tareekh:open-file";

export function CaseTopActions({ lang, title, text, url: given, remind: withRemind = true }: { lang: Lang; title: string; text: string; url?: string; remind?: boolean }) {
  const l = ui(lang);
  const c = CASE_PAGE[lang];

  // The phone's own share sheet where there is one; otherwise the link is copied.
  const share = async () => {
    const url = given ? new URL(given, window.location.origin).href : window.location.href.split("#")[0];
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${title}\n${text}\n${url}`);
      toast.success(c.linkCopied);
    } catch {
      toast.error(url);
    }
  };

  const remind = () => {
    window.dispatchEvent(new CustomEvent(OPEN_FILE_EVENT, { detail: "remind" }));
  };

  return (
    <div className="flex shrink-0 items-center gap-2">
      <button type="button" onClick={share} className="press inline-flex h-9 items-center gap-1.5 rounded-full border bg-sheet px-3.5 text-sm font-medium text-ink hover:border-forest/40">
        <Send className="size-4" aria-hidden /> <span className="hidden sm:inline">{l.share}</span>
        <span className="sr-only sm:hidden">{l.share}</span>
      </button>
      {withRemind && (
      <button type="button" onClick={remind} className="press inline-flex h-9 items-center gap-1.5 rounded-full bg-forest px-3.5 text-sm font-medium text-on-forest hover:bg-forest/90">
        <Bell className="size-4" aria-hidden /> <span className="hidden sm:inline">{l.remind}</span>
        <span className="sr-only sm:hidden">{l.remind}</span>
      </button>
      )}
    </div>
  );
}
