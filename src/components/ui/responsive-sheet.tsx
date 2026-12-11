"use client";

// One sheet for every "more detail" moment: a drawer that rises from the
// bottom edge on phones (drag or flick it away; Vaul), and a centred dialog
// on wider screens. Same title, same close, same content either way.
// While it is open, the phone's Back button closes it instead of leaving.

import { useEffect, useRef } from "react";
import { XIcon } from "lucide-react";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";

/**
 * Opening the sheet adds a history entry, so Back (Android's button, a swipe)
 * closes the sheet rather than the app. Closed any other way, the entry is
 * taken off again.
 */
function useBackCloses(open: boolean, onOpenChange: (open: boolean) => void) {
  const close = useRef(onOpenChange);
  useEffect(() => {
    close.current = onOpenChange;
  });
  useEffect(() => {
    if (!open) return;
    const mark = Math.random().toString(36).slice(2);
    window.history.pushState({ tareekhSheet: mark }, "");
    let popped = false;
    const onPop = () => {
      popped = true;
      close.current(false);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (popped) return;
      // Only while the entry is still the current one: a link inside the
      // sheet that went to another page must not be undone.
      window.setTimeout(() => {
        if ((window.history.state as { tareekhSheet?: string } | null)?.tareekhSheet !== mark) return;
        // Stepping back must not scroll the page (a new message may be scrolling into view).
        const scroll = window.history.scrollRestoration;
        window.history.scrollRestoration = "manual";
        window.addEventListener("popstate", () => (window.history.scrollRestoration = scroll), { once: true });
        window.history.back();
      }, 0);
    };
  }, [open]);
}

export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
  closeLabel = "Close",
  wide = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** The close button's name, in the person's language. */
  closeLabel?: string;
  /** For a whole case file: a wider dialog on desktop. */
  wide?: boolean;
}) {
  const desktop = useMediaQuery("(min-width: 640px)");
  useBackCloses(open, onOpenChange);
  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent closeLabel={closeLabel} className={cn("max-h-[88dvh] gap-0 overflow-y-auto rounded-xl p-0", wide ? "sm:max-w-2xl" : "sm:max-w-lg", className)}>
          <DialogHeader className="sticky top-0 z-10 border-b bg-popover/95 py-4 pr-14 pl-6 text-left backdrop-blur">
            <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
          </DialogHeader>
          <div className="px-6 py-5">{children}</div>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className={cn("max-h-[92dvh]", className)}>
        <DrawerHeader className="relative px-5 pt-3 pr-14 pb-2 text-left">
          <DrawerTitle className="text-lg">{title}</DrawerTitle>
          {description ? <DrawerDescription>{description}</DrawerDescription> : <DrawerDescription className="sr-only">{title}</DrawerDescription>}
          <DrawerClose
            aria-label={closeLabel}
            className="press absolute top-1 right-3 grid size-11 place-items-center rounded-full text-ink/70 outline-none hover:bg-ink/5 hover:text-ink focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <XIcon className="size-5" aria-hidden />
          </DrawerClose>
        </DrawerHeader>
        <div className="overflow-y-auto px-5 pt-1 pb-[max(env(safe-area-inset-bottom),1.25rem)]">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}
