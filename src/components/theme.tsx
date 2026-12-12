"use client";

// The theme: "light", "dark" or "system" (follow the device), remembered in
// this browser. The pre-paint script (theme-script.ts) sets it on load; this
// keeps it current as the person changes it, as the device switches, and
// across tabs. One hook for every switch, so they always agree.

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { THEME_KEY } from "@/lib/theme-script";
import { cn } from "@/lib/utils";

export type Theme = "light" | "dark" | "system";
const CHANGED = "tareekh:theme";

function stored(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

function apply(theme: Theme = stored()) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const html = document.documentElement;
  if (html.classList.contains("dark") === dark) return;
  // Every colour flips in the same frame: no element lags behind on its own hover transition.
  html.classList.add("theme-switching");
  html.classList.toggle("dark", dark);
  html.style.colorScheme = dark ? "dark" : "light";
  // The browser bar follows the page, not only the device setting.
  const paper = getComputedStyle(html).getPropertyValue("--paper").trim();
  if (paper) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", paper));
  void html.offsetHeight;
  requestAnimationFrame(() => html.classList.remove("theme-switching"));
}

export function setTheme(theme: Theme) {
  try {
    if (theme === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  apply(theme);
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  const device = window.matchMedia("(prefers-color-scheme: dark)");
  const follow = () => {
    apply();
    onChange();
  };
  device.addEventListener("change", follow);
  window.addEventListener("storage", follow);
  window.addEventListener(CHANGED, onChange);
  return () => {
    device.removeEventListener("change", follow);
    window.removeEventListener("storage", follow);
    window.removeEventListener(CHANGED, onChange);
  };
}

const resolvedNow = () => (document.documentElement.classList.contains("dark") ? "dark" : "light");

/** The chosen theme and what it resolves to right now. "system"/"light" on the server. */
export function useTheme(): { theme: Theme; resolved: "light" | "dark" } {
  const theme = useSyncExternalStore(subscribe, stored, () => "system" as Theme);
  const resolved = useSyncExternalStore(subscribe, resolvedNow, () => "light" as const);
  return { theme, resolved };
}

/** Mounted once in the root layout: keeps "system" following the device everywhere. */
export function ThemeSync() {
  useTheme();
  return null;
}

export const THEME_ICONS = { light: Sun, dark: Moon, system: Monitor } as const;

/** Three small segments (light, dark, device), for menus and the console sidebar. */
export function ThemeSegments({ labels, className, withText = false }: { labels: { theme: string; light: string; dark: string; system: string }; className?: string; withText?: boolean }) {
  const { theme } = useTheme();
  return (
    <div role="radiogroup" aria-label={labels.theme} className={cn("grid grid-cols-3 gap-1 rounded-lg bg-muted p-1", withText && "gap-0.5 bg-ledger p-0.5", className)}>
      {(["light", "dark", "system"] as const).map((t) => {
        const Icon = THEME_ICONS[t];
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={theme === t}
            aria-label={labels[t]}
            title={labels[t]}
            onClick={() => setTheme(t)}
            className={cn(
              "press grid h-8 place-items-center rounded-md text-muted-foreground hover:text-ink",
              withText && "flex items-center justify-center gap-1.5 text-[0.75rem] font-medium",
              theme === t && "bg-card text-ink shadow-soft",
            )}
          >
            <Icon className={withText ? "size-3.5" : "size-4"} aria-hidden />
            {withText && <span aria-hidden>{t === "system" ? "Device" : labels[t]}</span>}
          </button>
        );
      })}
    </div>
  );
}
