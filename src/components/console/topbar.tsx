"use client";

// A page's own buttons in the shell's 64px top bar (the Docket frames put
// them there, beside the crumbs). The page renders <TopActions> anywhere; on
// laptops it moves into the bar, on phones it stays at the top of the page.

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const noop = () => () => {};

export const TOPBAR_ID = "shell-topbar-actions";
export const TOPCRUMB_ID = "shell-topbar-crumb";

function useTarget(id: string) {
  return useSyncExternalStore(
    noop,
    () => document.getElementById(id),
    () => null,
  );
}

/** The last crumb in the top bar (a case's title, say). Shown only where the bar is. */
export function TopCrumb({ children }: { children: React.ReactNode }) {
  const target = useTarget(TOPCRUMB_ID);
  return target ? createPortal(children, target) : null;
}

export function TopActions({ children }: { children: React.ReactNode }) {
  const target = useSyncExternalStore(
    noop,
    () => document.getElementById(TOPBAR_ID),
    () => null,
  );
  const wide = useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(min-width: 1024px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false,
  );
  if (target && wide) return createPortal(<div className="flex items-center gap-2">{children}</div>, target);
  return <div className="mb-5 flex flex-wrap items-center gap-2 lg:hidden">{children}</div>;
}
