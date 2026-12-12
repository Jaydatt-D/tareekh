"use client";

// The theme: "light", "dark" or "system" (follow the device), remembered in
// this browser. The pre-paint script (theme-script.ts) sets it on load; this
// keeps it current as the person changes it, as the device switches, and
// across tabs. One hook for every switch, so they always agree.

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { THEME_KEY } from "@/lib/theme-script";
import { cn } from "@/lib/utils";
import { SlideMarker } from "@/components/ui/slide-marker";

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

// Where the last tap landed: the new theme spreads out from there.
let lastPoint: { x: number; y: number } | null = null;
function watchTaps() {
  if (typeof window === "undefined" || (window as { __tareekhTaps?: boolean }).__tareekhTaps) return;
  (window as { __tareekhTaps?: boolean }).__tareekhTaps = true;
  window.addEventListener("pointerdown", (e) => (lastPoint = { x: e.clientX, y: e.clientY }), { capture: true, passive: true });
  window.addEventListener("keydown", () => (lastPoint = null), { capture: true, passive: true });
}

function flip(dark: boolean) {
  const html = document.documentElement;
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

function apply(theme: Theme = stored(), reveal = false) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const html = document.documentElement;
  if (html.classList.contains("dark") === dark) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reveal || still || typeof document.startViewTransition !== "function") return flip(dark);
  // From the tap (or, from the keyboard, the middle of the screen), a circle
  // big enough to reach the farthest corner.
  const x = lastPoint?.x ?? window.innerWidth / 2;
  const y = lastPoint?.y ?? window.innerHeight / 2;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  html.style.setProperty("--vt-x", `${x}px`);
  html.style.setProperty("--vt-y", `${y}px`);
  html.style.setProperty("--vt-r", `${Math.ceil(r)}px`);
  html.classList.add("theme-vt");
  const done = () => html.classList.remove("theme-vt");
  try {
    document.startViewTransition(() => flip(dark)).finished.then(done, done);
  } catch {
    done();
    flip(dark);
  }
}

export function setTheme(theme: Theme) {
  try {
    if (theme === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  apply(theme, true);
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
  // The device may have switched between the first paint and now (before this
  // listener existed): catch up once. A no-op when nothing changed.
  apply();
  return () => {
    device.removeEventListener("change", follow);
    window.removeEventListener("storage", follow);
    window.removeEventListener(CHANGED, onChange);
  };
}

const resolvedNow = () => (document.documentElement.classList.contains("dark") ? "dark" : "light");

/** The chosen theme and what it resolves to right now. "system"/"light" on the server. */
export function useTheme(): { theme: Theme; resolved: "light" | "dark" } {
  watchTaps();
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
    <div role="radiogroup" aria-label={labels.theme} className={cn("relative grid grid-cols-3 gap-1 rounded-lg bg-muted p-1", withText && "gap-0.5 bg-ledger p-0.5", className)}>
      {/* The thumb glides to the chosen theme. */}
      <SlideMarker match='[aria-checked="true"]' className="rounded-md bg-card shadow-soft" />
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
              "press relative z-[1] grid h-8 min-w-0 place-items-center rounded-md text-muted-foreground hover:bg-ink/5 hover:text-ink",
              withText && "flex items-center justify-center gap-1.5 text-[0.75rem] font-medium",
              theme === t && "text-ink hover:bg-transparent",
            )}
          >
            <Icon key={theme === t ? "on" : "off"} className={cn(withText ? "size-3.5 shrink-0" : "size-4", theme === t && "swap-in")} aria-hidden />
            {withText && (
              <span aria-hidden className="truncate">
                {t === "system" ? "Device" : labels[t]}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
