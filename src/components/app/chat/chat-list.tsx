"use client";

// Older chats on this device, newest first: tap one to go back to it, or
// start a new one. Each chat keeps to its own case.

import { useEffect, useState } from "react";
import { Briefcase, MessageSquare, SquarePen, Trash2 } from "lucide-react";
import type { SavedChat } from "@/components/app/chats";
import type { UiLabels } from "@/core/i18n/ui";
import { cn } from "@/lib/utils";

/** Today: the time. Earlier: the date. */
function when(iso: string, bcp47: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString(bcp47, { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString(bcp47, { day: "numeric", month: "short" });
}

export function ChatList({
  chats,
  current,
  bcp47,
  labels,
  onOpen,
  onNew,
  onDelete,
}: {
  chats: SavedChat[];
  current: string;
  bcp47: string;
  labels: Pick<UiLabels, "newChat" | "deleteChat">;
  onOpen: (chat: SavedChat) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}) {
  // Deleting takes two taps: the first asks, the second deletes. The question
  // goes away by itself after a few seconds, or with Escape.
  const [asking, setAsking] = useState<string | null>(null);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(null), 4000);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAsking(null);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [asking]);
  return (
    <div className="space-y-3 pb-2">
      <button
        type="button"
        onClick={onNew}
        className="press flex h-12 w-full items-center gap-3 rounded-xl bg-stamp px-4 font-semibold text-stamp-foreground hover:bg-stamp/90"
      >
        <SquarePen className="size-5" aria-hidden /> {labels.newChat}
      </button>
      {chats.length > 0 && (
        <ul className="grid gap-1">
          {chats.map((c) => (
            <li key={c.id} className={cn("group flex items-center gap-1 rounded-xl pr-1 transition-colors hover:bg-ink/5", c.id === current && "bg-ink/[0.06]")}>
              <button
                type="button"
                onClick={() => onOpen(c)}
                aria-current={c.id === current ? "true" : undefined}
                className="press flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-left"
              >
                {c.cnr ? <Briefcase className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : <MessageSquare className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                <span className="min-w-0 flex-1">
                  <span lang={c.lang} className="block truncate font-medium text-ink">
                    {c.title || "…"}
                  </span>
                  <span className="block text-xs text-muted-foreground">{when(c.updatedAt, bcp47)}</span>
                </span>
              </button>
              {asking === c.id ? (
                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    setAsking(null);
                    onDelete(c.id);
                  }}
                  onBlur={() => setAsking(null)}
                  aria-label={`${labels.deleteChat}? ${c.title}`}
                  className="press flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-tareekh px-3 text-sm font-semibold text-tareekh-foreground hover:bg-tareekh/90"
                >
                  <Trash2 className="size-4" aria-hidden /> {labels.deleteChat}?
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAsking(c.id)}
                  aria-label={`${labels.deleteChat}: ${c.title}`}
                  className="press grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-tareekh/10 hover:text-tareekh"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
