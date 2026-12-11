"use client";

// A calm scroll-in: fade and a 10px rise, once. Anything already on screen when
// the page opens is left alone (no flash, nothing for an audit to catch
// mid-fade), and with reduced motion nothing moves at all. Without script the
// content is simply shown.

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function Reveal({ as: Tag = "div", className, delay = 0, children, ...rest }: { as?: "div" | "section" | "li" | "ol"; className?: string; delay?: number; children: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    el.dataset.reveal = "waiting";
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.dataset.reveal = "shown";
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag
      ref={ref as React.Ref<never>}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={cn(
        "transition-[opacity,translate] duration-[420ms] ease-(--ease-out) data-[reveal=waiting]:translate-y-2.5 data-[reveal=waiting]:opacity-0",
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
