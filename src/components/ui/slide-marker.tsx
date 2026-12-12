"use client";

// A marker that glides to whichever choice is on: the thumb behind the chosen
// segment of a switch, or the line under the chosen tab. Put it inside the
// row (which must be position: relative); it finds the chosen child by
// `match` and follows it as the choice changes or the row resizes. It is
// placed without motion the first time, so nothing slides in on page load.

import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function SlideMarker({ match, variant = "fill", className }: { match: string; variant?: "fill" | "underline"; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    let frame = 0;
    const place = () => {
      const on = host.querySelector<HTMLElement>(match);
      if (!on) {
        el.style.opacity = "0";
        return;
      }
      el.style.opacity = "1";
      el.style.width = `${on.offsetWidth}px`;
      if (variant === "fill") {
        el.style.height = `${on.offsetHeight}px`;
        el.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
      } else {
        // Under the chosen tab, on whichever row it wrapped to.
        el.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop + on.offsetHeight - 2}px)`;
      }
      // Motion only from the second placement on.
      if (!el.dataset.ready) frame = requestAnimationFrame(() => (el.dataset.ready = "true"));
    };
    place();
    const changes = new MutationObserver(place);
    changes.observe(host, { subtree: true, attributes: true, attributeFilter: ["data-state", "aria-checked", "aria-current", "aria-selected"] });
    const sizes = new ResizeObserver(place);
    sizes.observe(host);
    for (const child of Array.from(host.children)) if (child !== el) sizes.observe(child);
    // Webfonts change the widths once they arrive.
    void document.fonts?.ready.then(place);
    return () => {
      cancelAnimationFrame(frame);
      changes.disconnect();
      sizes.disconnect();
    };
  }, [match, variant]);
  return (
    <span
      ref={ref}
      aria-hidden
      className={cn("slide-marker pointer-events-none absolute left-0", variant === "fill" ? "top-0" : "top-0 h-0.5 rounded-full bg-forest", className)}
    />
  );
}
