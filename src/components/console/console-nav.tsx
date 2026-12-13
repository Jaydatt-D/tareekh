"use client";

// The console's navigation (Docket frames C01–C09): a sidebar on wide screens that folds down to an
// icon rail (the choice is remembered; below 1280px it starts folded), a top
// bar with a slide-in drawer on phones, and a Ctrl+K palette everywhere to
// jump to a page or straight to a case by its CNR.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, ArrowRight, ArrowUpRight, BellRing, BriefcaseBusiness, FolderOpen, Gauge, HandHelping, KeyRound, LogOut, Menu, MessagesSquare, Mic, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { Brand, BrandMark } from "@/components/app/brand";
import { ThemeSegments, THEME_ICONS, setTheme, useTheme, type Theme } from "@/components/theme";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { TOPBAR_ID } from "@/components/console/topbar";

const GROUPS = [
  {
    label: "Monitor",
    items: [
      { href: "/console", label: "Overview", icon: Gauge, keys: "G O" },
      { href: "/console/cases", label: "Cases", icon: FolderOpen, keys: "G C" },
      { href: "/console/conversations", label: "Conversations", icon: MessagesSquare, keys: "G T" },
    ],
  },
  {
    label: "Act",
    items: [
      { href: "/console/outbox", label: "Reminders", icon: BellRing, keys: "G R" },
      { href: "/console/assist", label: "Volunteer queue", icon: HandHelping, keys: "G V" },
      { href: "/console/lawyers", label: "Lawyers", icon: BriefcaseBusiness, keys: "G L" },
    ],
  },
  {
    label: "Operate",
    items: [
      { href: "/console/system", label: "System", icon: Activity, keys: "G S" },
      { href: "/console/usage", label: "API usage", icon: KeyRound, keys: "G U" },
    ],
  },
];
const ITEMS = GROUPS.flatMap((g) => g.items);

/** What the server layout knows about the console right now, for badges and the health card. */
export type ConsoleStatus = {
  failed: number;
  waiting: number;
  usageLow: number;
  allServing: boolean;
  stepsDown: string[];
  simulated: string[];
  signedIn: boolean;
};
const THEME_LABELS = { theme: "Theme", light: "Light", dark: "Dark", system: "Match device" };

function isActive(path: string, href: string) {
  return href === "/console" ? path === "/console" : path.startsWith(href);
}

/* ---------- Sidebar state: remembered choice + screen width ---------- */

const PREF_KEY = "tareekh.console.sidebar";
type Pref = "collapsed" | "expanded" | null;
const prefListeners = new Set<() => void>();

function readPref(): Pref {
  try {
    const v = localStorage.getItem(PREF_KEY);
    return v === "collapsed" || v === "expanded" ? v : null;
  } catch {
    return null;
  }
}
function writePref(v: Exclude<Pref, null>) {
  try {
    localStorage.setItem(PREF_KEY, v);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  prefListeners.forEach((l) => l());
}
function subscribePref(cb: () => void) {
  prefListeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    prefListeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

const WIDE = "(min-width: 1280px)";
function subscribeWide(cb: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const noop = () => () => {};

/**
 * "auto" until the browser has told us the width and the saved choice; the
 * CSS then folds the rail below 1280px by itself, so nothing jumps on load.
 */
function useSidebar() {
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const pref = useSyncExternalStore(subscribePref, readPref, () => null);
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);
  // Below 1280px the rail is folded unless opened for the moment (not remembered).
  const [narrowOpen, setNarrowOpen] = useState(false);
  // Animate the width only after the first paint, never on load.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(t);
  }, []);

  const collapsed: boolean | null = !hydrated ? null : wide ? pref === "collapsed" : !narrowOpen;
  const toggle = () => {
    if (wide) writePref(collapsed ? "expanded" : "collapsed");
    else setNarrowOpen((o) => !o);
  };
  return { collapsed, toggle, settled };
}

/* The rail's look is driven by data-state on the <aside> (group "side"):
   "collapsed", "expanded", or "auto" (before hydration: folded below xl). */
const RAIL_HIDE = "group-data-[state=collapsed]/side:hidden max-xl:group-data-[state=auto]/side:hidden";
const RAIL_SHOW = "hidden group-data-[state=collapsed]/side:flex max-xl:group-data-[state=auto]/side:flex";
const RAIL_FADE = "whitespace-nowrap transition-opacity duration-220 ease-(--ease-out) group-data-[state=collapsed]/side:opacity-0 max-xl:group-data-[state=auto]/side:opacity-0";

function RailTip({ rail, label, children }: { rail: boolean; label: string; children: React.ReactNode }) {
  // The tooltip stays mounted so its trigger never remounts (keeps focus);
  // it only has content while the sidebar is a rail.
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      {rail && (
        <TooltipContent side="right" sideOffset={8}>
          {label}
        </TooltipContent>
      )}
    </Tooltip>
  );
}

function badgeFor(href: string, s?: ConsoleStatus): { text: string; tone: "verm" | "marigold" } | null {
  if (!s) return null;
  if (href === "/console/outbox" && s.failed > 0) return { text: `${s.failed} failed`, tone: "verm" };
  if (href === "/console/assist" && s.waiting > 0) return { text: String(s.waiting), tone: "marigold" };
  if (href === "/console/usage" && s.usageLow > 0) return { text: "Low", tone: "marigold" };
  return null;
}

function NavList({ onNavigate, rail = false, status }: { onNavigate?: () => void; rail?: boolean; status?: ConsoleStatus }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-4 px-3" aria-label="Console">
      {GROUPS.map((g) => (
        <div key={g.label}>
          <p className={cn("label flex h-6 items-center px-3.5 text-[0.625rem]", RAIL_FADE)}>{g.label}</p>
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const active = isActive(path, item.href);
              const badge = badgeFor(item.href, status);
              return (
                <li key={item.href}>
                  <RailTip rail={rail} label={badge ? `${item.label} (${badge.text})` : item.label}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex h-10 items-center gap-3 overflow-hidden rounded-lg px-3.5 text-[0.875rem] transition-colors duration-220",
                        active ? "bg-forest-soft font-semibold text-forest" : "font-medium text-ink2 hover:bg-ink/5 hover:text-ink",
                      )}
                    >
                      <item.icon className={cn("size-[1.0625rem] shrink-0", active ? "text-forest" : "text-ink2")} aria-hidden />
                      <span className={cn("flex-1", RAIL_FADE)}>{item.label}</span>
                      {badge && (
                        <span
                          key={badge.text}
                          className={cn(
                            "bump tnum rounded-md px-1.5 py-px font-mono text-[0.625rem] tracking-[0.04em] uppercase",
                            badge.tone === "verm" ? "bg-verm-soft text-verm" : "bg-marigold text-on-marigold",
                            RAIL_FADE,
                          )}
                        >
                          {badge.text}
                        </span>
                      )}
                      {badge && <span className={cn("absolute top-2 right-2 size-2 rounded-full", badge.tone === "verm" ? "bg-verm" : "bg-marigold", RAIL_SHOW)} aria-hidden />}
                    </Link>
                  </RailTip>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function ThemeCycle({ rail }: { rail: boolean }) {
  const { theme } = useTheme();
  const order: Theme[] = ["light", "dark", "system"];
  const next = order[(order.indexOf(theme) + 1) % order.length];
  const Icon = THEME_ICONS[theme];
  const label = `Theme: ${THEME_LABELS[theme]}. Switch to ${THEME_LABELS[next]}`;
  return (
    <RailTip rail={rail} label={label}>
      <button type="button" onClick={() => setTheme(next)} aria-label={label} className="press grid h-10 w-full place-items-center rounded-lg bg-ledger text-ink/75 hover:text-ink">
        <Icon className="size-[1.15rem]" aria-hidden />
      </button>
    </RailTip>
  );
}

/** The health card: whether every step has a provider serving it, and what is only simulated. */
function Health({ status, className }: { status?: ConsoleStatus; className?: string }) {
  if (!status) return null;
  const ok = status.allServing;
  return (
    <Link
      href="/console/system"
      className={cn("block rounded-xl px-3.5 py-3 transition-colors duration-220", ok ? "bg-forest-soft hover:bg-forest-soft/80" : "bg-verm-soft hover:bg-verm-soft/80", className)}
    >
      <span className="flex items-center gap-2 text-[0.8125rem] font-semibold text-ink">
        <span className={cn("live-dot size-2 shrink-0 rounded-full", ok ? "bg-forest text-forest" : "bg-verm text-verm")} aria-hidden />
        {ok ? "Every step is serving" : `Down: ${status.stepsDown.join(", ")}`}
      </span>
      {status.simulated.length > 0 && <span className="mt-1 block text-[0.75rem] leading-snug text-ink2">{status.simulated.join(" and ")} {status.simulated.length === 1 ? "is" : "are"} simulated.</span>}
    </Link>
  );
}

function SidebarFooterLink({ rail, className }: { rail: boolean; className?: string }) {
  return (
    <RailTip rail={rail} label="Open the voice app">
      <Link href="/" className={cn("flex h-10 items-center gap-3 overflow-hidden rounded-lg px-3.5 text-[0.875rem] font-medium text-ink2 hover:bg-ink/5 hover:text-ink", className)}>
        <Mic className="size-[1.0625rem] shrink-0" aria-hidden />
        <span className={cn("flex-1", RAIL_FADE)}>Open the voice app</span>
        <ArrowUpRight className={cn("size-3.5 shrink-0", RAIL_FADE)} aria-hidden />
      </Link>
    </RailTip>
  );
}

async function signOut() {
  await fetch("/api/v1/console/session", { method: "DELETE" }).catch(() => null);
  // A full reload, so the server layout shows the sign-in form again.
  window.location.reload();
}

/** Who is signed in, and a way out. */
function UserCard({ status, className }: { status?: ConsoleStatus; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 rounded-xl border border-rule bg-paper p-2.5", className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-forest-soft font-mono text-[0.75rem] font-semibold text-forest" aria-hidden>
        OP
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[0.875rem] font-semibold">Operator</span>
        <span className="label block truncate text-[0.5625rem]">{status?.signedIn ? "Signed in" : "Local, no password"}</span>
      </span>
      {status?.signedIn && (
        <button type="button" onClick={signOut} aria-label="Sign out" title="Sign out" className="press grid size-8 shrink-0 place-items-center rounded-lg text-ink2 hover:bg-ink/5 hover:text-ink">
          <LogOut className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

function Crumbs() {
  const path = usePathname();
  const here = ITEMS.filter((i) => isActive(path, i.href)).at(-1);
  return (
    <div className="sticky top-0 z-30 hidden h-16 items-center gap-4 border-b border-rule bg-paper/90 px-10 backdrop-blur lg:flex">
      <nav aria-label="Breadcrumb" className="label flex shrink-0 items-center gap-2">
        <Link href="/console" className="hover:text-ink">
          Console
        </Link>
        {here && (
          <>
            <span aria-hidden>/</span>
            <span className="text-ink" aria-current="page">
              {here.label}
            </span>
          </>
        )}
      </nav>
      <div id={TOPBAR_ID} className="ml-auto flex min-w-0 items-center justify-end gap-2" />
    </div>
  );
}

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

export function ConsoleShell({ children, banner, status }: { children: React.ReactNode; banner?: React.ReactNode; status?: ConsoleStatus }) {
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();
  const { collapsed, toggle, settled } = useSidebar();
  const toggleRef = useRef(toggle);
  useEffect(() => {
    toggleRef.current = toggle;
  });
  const rail = collapsed === true;
  const mac = useSyncExternalStore(noop, isMac, () => true);
  const shortcut = mac ? "⌘K" : "Ctrl K";

  useEffect(() => {
    let g = 0;
    const on = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPalette((o) => !o);
        return;
      }
      if (e.key === "\\" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        toggleRef.current();
        return;
      }
      // "G" then a letter jumps to a page, as the palette shows, when no field has focus.
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
      const k = e.key.toUpperCase();
      if (k === "G") {
        g = Date.now();
        return;
      }
      if (Date.now() - g < 1200) {
        const hit = ITEMS.find((i) => i.keys.endsWith(` ${k}`));
        g = 0;
        if (hit) router.push(hit.href);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [router]);

  const go = (href: string) => {
    setPalette(false);
    setQuery("");
    router.push(href);
  };
  const cnr = normalizeCnr(query);
  const cnrOk = query.trim().length >= 16 && isValidCnr(cnr);
  const toggleLabel = rail ? "Expand sidebar" : "Collapse sidebar";

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-dvh bg-paper" lang="en">
        {/* Sidebar: full on wide screens, an icon rail when folded */}
        <aside
          id="console-sidebar"
          data-state={collapsed === null ? "auto" : collapsed ? "collapsed" : "expanded"}
          className={cn(
            "group/side sticky top-0 hidden h-dvh w-62 shrink-0 flex-col overflow-hidden border-r border-rule bg-sheet lg:flex",
            "data-[state=collapsed]:w-[4.5rem] max-xl:data-[state=auto]:w-[4.5rem]",
            settled && "transition-[width] duration-330 ease-(--ease-out) motion-reduce:transition-none",
          )}
        >
          <div className="flex h-16 shrink-0 items-center px-4">
            <Brand href="/console" sub="Operator console" className={cn("px-1", RAIL_HIDE)} />
            <Link href="/console" aria-label="Tareekh console, overview" className={cn("min-h-11 items-center rounded-lg px-1.5", RAIL_SHOW)}>
              <BrandMark />
            </Link>
          </div>
          <div className="px-3 pb-4">
            <RailTip rail={rail} label={`Jump to (${shortcut})`}>
              <button
                type="button"
                onClick={() => setPalette(true)}
                aria-label={`Jump to a page or a case (${shortcut})`}
                className="flex h-10 w-full items-center gap-3 overflow-hidden rounded-lg border border-rule bg-paper px-3.5 text-[0.875rem] text-ink2 transition-colors duration-220 hover:border-forest/40 hover:text-ink"
              >
                <Search className="size-[1.0625rem] shrink-0" aria-hidden />
                <span className={cn("min-w-0 flex-1 truncate text-left", RAIL_FADE)}>Jump to…</span>
                <kbd className={cn("shrink-0 rounded border border-rule bg-ledger px-1.5 font-mono text-[0.625rem] whitespace-nowrap", RAIL_FADE)}>{shortcut}</kbd>
              </button>
            </RailTip>
          </div>
          <div className="flex-1 overflow-x-hidden overflow-y-auto">
            <NavList rail={rail} status={status} />
            <div className={cn("mt-4 px-3", RAIL_HIDE)}>
              <Health status={status} />
            </div>
            <div className="mt-2 px-3">
              <SidebarFooterLink rail={rail} />
            </div>
          </div>
          <div className="space-y-2 p-3">
            <UserCard status={status} className={RAIL_HIDE} />
            <div className={cn("flex items-center gap-1.5", RAIL_HIDE)}>
              <ThemeSegments labels={THEME_LABELS} withText className="flex-1" />
              <RailTip rail={rail} label={toggleLabel}>
                <button
                  type="button"
                  onClick={toggle}
                  aria-label={toggleLabel}
                  aria-expanded={!rail}
                  aria-controls="console-sidebar"
                  className="press grid size-9 shrink-0 place-items-center rounded-lg text-ink2 hover:bg-ink/5 hover:text-ink"
                >
                  <PanelLeftClose className="size-[1.0625rem]" aria-hidden />
                </button>
              </RailTip>
            </div>
            <div className={cn("flex-col gap-1.5", RAIL_SHOW)}>
              <ThemeCycle rail={rail} />
              <RailTip rail={rail} label={toggleLabel}>
                <button
                  type="button"
                  onClick={toggle}
                  aria-label={toggleLabel}
                  aria-expanded={!rail}
                  aria-controls="console-sidebar"
                  className="press grid h-10 w-full place-items-center rounded-lg text-ink2 hover:bg-ink/5 hover:text-ink"
                >
                  <PanelLeftOpen className="size-[1.0625rem]" aria-hidden />
                </button>
              </RailTip>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {/* Phone and small-tablet top bar */}
          <div className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-paper/90 px-3 backdrop-blur lg:hidden">
            <button type="button" onClick={() => setMenu(true)} aria-label="Open menu" className="relative grid size-11 place-items-center rounded-lg hover:bg-ink/5">
              <Menu className="size-5" aria-hidden />
              {status && (status.failed > 0 || status.waiting > 0) && <span className="absolute top-2.5 right-2.5 size-2 rounded-full bg-verm" aria-hidden />}
            </button>
            <Brand href="/console" sub="Operator console" />
            <button type="button" onClick={() => setPalette(true)} aria-label="Search" className="ml-auto grid size-11 place-items-center rounded-lg hover:bg-ink/5">
              <Search className="size-5" aria-hidden />
            </button>
          </div>
          {/* Laptop top bar: where you are in the diary's mono hand, and the page's own buttons. */}
          <Crumbs />
          {banner}
          {/* @container/main: pages lay out by the room beside the sidebar (open or folded), not by the window. */}
          <div className="@container/main mx-auto max-w-[90rem] px-4 py-6 sm:px-6 sm:py-8 xl:px-10">{children}</div>
        </div>

        <Sheet open={menu} onOpenChange={setMenu}>
          <SheetContent side="left" className="w-72 gap-0 overflow-y-auto bg-sheet p-0">
            <SheetTitle className="sr-only">Console menu</SheetTitle>
            <SheetDescription className="sr-only">Pages of the operator console</SheetDescription>
            <div className="flex h-16 items-center px-5">
              <Brand href="/console" sub="Operator console" />
            </div>
            <NavList onNavigate={() => setMenu(false)} status={status} />
            <div className="mt-4 px-3">
              <Health status={status} />
            </div>
            <div className="mt-auto space-y-2 p-3">
              <SidebarFooterLink rail={false} />
              <UserCard status={status} />
              <ThemeSegments labels={THEME_LABELS} withText />
            </div>
          </SheetContent>
        </Sheet>

        <CommandDialog open={palette} onOpenChange={setPalette} title="Search the console" description="Jump to a page, or open a case by its CNR" className="sm:max-w-xl">
          <CommandInput placeholder="Type a page, or a 16-character CNR…" value={query} onValueChange={setQuery} />
          <CommandList className="max-h-[26rem]">
            <CommandEmpty>Nothing matches. A CNR has 16 characters, like BRPT010012342023.</CommandEmpty>
            {cnrOk && (
              <CommandGroup heading="Case">
                <CommandItem value={`case ${query}`} onSelect={() => go(`/console/case/${cnr}?lang=en`)} className="gap-3 py-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-forest text-on-forest">
                    <FolderOpen aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">Open case {cnr}</span>
                    <span className="block font-mono text-[0.6875rem] text-ink2">Case page, in English</span>
                  </span>
                  <ArrowRight aria-hidden className="text-ink2" />
                </CommandItem>
              </CommandGroup>
            )}
            <CommandGroup heading="Pages">
              {ITEMS.map((item) => {
                const badge = badgeFor(item.href, status);
                return (
                  <CommandItem key={item.href} value={item.label} onSelect={() => go(item.href)} className="gap-3 py-2">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ledger text-ink2">
                      <item.icon aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{item.label}</span>
                      {badge && <span className={cn("block font-mono text-[0.625rem] tracking-[0.05em] uppercase", badge.tone === "verm" ? "text-verm" : "text-ink2")}>{badge.tone === "marigold" && /^\d+$/.test(badge.text) ? `${badge.text} waiting` : badge.text}</span>}
                    </span>
                    <CommandShortcut className="font-mono">{item.keys}</CommandShortcut>
                  </CommandItem>
                );
              })}
              <CommandItem value="Voice app home" onSelect={() => go("/")} className="gap-3 py-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ledger text-ink2">
                  <Mic aria-hidden />
                </span>
                <span className="flex-1 font-medium">Open the voice app</span>
                <CommandShortcut>↗</CommandShortcut>
              </CommandItem>
            </CommandGroup>
          </CommandList>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-rule bg-ledger/60 px-4 py-2.5 font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase" aria-hidden>
            <span>↑↓ Move</span>
            <span>↵ Open</span>
            <span>Esc Close</span>
            <span className="ml-auto">A CNR has 16 characters</span>
          </div>
        </CommandDialog>
      </div>
    </TooltipProvider>
  );
}
