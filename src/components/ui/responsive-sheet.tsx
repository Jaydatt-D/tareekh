"use client";

// One sheet for every "more detail" moment: a drawer that rises from the
// bottom edge on phones (drag or flick it away; Vaul), and a centred dialog
// on wider screens. Same title, same close, same content either way.

import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";

export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
  wide = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** For a whole case file: a wider dialog on desktop. */
  wide?: boolean;
}) {
  const desktop = useMediaQuery("(min-width: 640px)");
  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className={cn("max-h-[88dvh] gap-0 overflow-y-auto rounded-2xl p-0", wide ? "sm:max-w-2xl" : "sm:max-w-lg", className)}>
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
        <DrawerHeader className="px-5 pt-3 pb-2 text-left">
          <DrawerTitle className="text-lg">{title}</DrawerTitle>
          {description ? <DrawerDescription>{description}</DrawerDescription> : <DrawerDescription className="sr-only">{title}</DrawerDescription>}
        </DrawerHeader>
        <div className="overflow-y-auto px-5 pt-1 pb-[max(env(safe-area-inset-bottom),1.25rem)]">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}
