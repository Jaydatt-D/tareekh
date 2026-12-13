"use client";

// The lawyer console's frame (Docket frames L01–L06): a sidebar with a client
// finder, page counts, the "Add a client" card, who is signed in and the
// theme; a 64px top bar with crumbs and the page's own buttons; a drawer on
// phones; and Ctrl+K to jump to a client or a page.

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, BellRing, FolderOpen, Gauge, HeartHandshake, KeyRound, Menu, PanelLeftClose, PanelLeftOpen, Search, Send } from "lucide-react";
import { Brand } from "@/components/app/brand";
import { SignOut } from "@/components/lawyer/forms";
import { ThemeSegments } from "@/components/theme";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { TOPBAR_ID, TOPCRUMB_ID } from "@/components/console/topbar";
import { cn } from "@/lib/utils";
import { PageMicSlot } from "@/components/voice/page-mic";
import { VoiceLangPicker } from "@/components/voice/lawyer-mic";

const NAV = [
  { href: "/lawyer", label: "Overview", icon: Gauge },
  { href: "/lawyer/cases", label: "Clients' cases", icon: FolderOpen },
  { href: "/lawyer/requests", label: "Updates sent", icon: Send },
  { href: "/lawyer/reminders", label: "Reminders", icon: BellRing },
  { href: "/lawyer/volunteer", label: "Volunteer queue", icon: HeartHandshake },
];
const THEME_LABELS = { theme: "Theme", light: "Light", dark: "Dark", system: "Device" };

export type ShellClient = { id: number; name: string; title: string; cnr: string };

const isActive = (path: string, href: string) => (href === "/lawyer" ? path === href : path.startsWith(href));
const initials = (name: string) =>
  name
    .replace(/^Adv\.\s*/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
const noop = () => () => {};

/* The sidebar folds to a 72px rail (panel button or Ctrl/⌘ + \); the choice is remembered. */
const RAIL_KEY = "tareekh.lawyer.sidebar";
const railListeners = new Set<() => void>();
const readRail = () => {
  try {
    return localStorage.getItem(RAIL_KEY) === "rail";
  } catch {
    return false;
  }
};
const subscribeRail = (cb: () => void) => {
  railListeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    railListeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
};
const setRail = (on: boolean) => {
  try {
    localStorage.setItem(RAIL_KEY, on ? "rail" : "full");
  } catch {
    // Private mode: it lasts for this page only.
  }
  railListeners.forEach((l) => l());
};
/** Hidden while the sidebar is a rail. */
const FULL = "group-data-[rail=true]/side:hidden";
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function NavList({ clients, waiting, onNavigate }: { clients: number; waiting: number; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Lawyer console" className="px-3">
      <ul className="space-y-0.5">
        {NAV.map((n) => {
          const active = isActive(path, n.href);
          const count = n.href === "/lawyer/cases" ? clients : n.href === "/lawyer/requests" ? waiting : 0;
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                title={n.label}
                className={cn(
                  "relative flex h-10 items-center gap-3 rounded-lg px-3.5 text-[0.875rem] transition-colors duration-220 group-data-[rail=true]/side:justify-center group-data-[rail=true]/side:px-0",
                  active ? "bg-forest-soft font-semibold text-forest" : "font-medium text-ink2 hover:bg-ink/5 hover:text-ink",
                )}
              >
                <n.icon className="size-[1.0625rem] shrink-0" aria-hidden />
                <span className={cn("flex-1 whitespace-nowrap", FULL)}>{n.label}</span>
                {count > 0 && n.href === "/lawyer/requests" && <span className="absolute top-2 right-3 hidden size-2 rounded-full bg-marigold group-data-[rail=true]/side:block" aria-hidden />}
                {count > 0 && (
                  <span
                    key={count}
                    className={cn(FULL, "bump tnum rounded-full px-2 py-px font-mono text-[0.6875rem]", n.href === "/lawyer/requests" ? "bg-marigold text-on-marigold" : "bg-ledger text-ink2")}
                    aria-label={n.href === "/lawyer/requests" ? `${count} waiting` : `${count} clients`}
                  >
                    {count}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function AddClientCard({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="mx-3 rounded-xl bg-ledger p-3.5">
      <p className="text-[0.875rem] font-semibold">Add a client</p>
      <p className="mt-1 text-[0.75rem] leading-snug text-ink2">Ask your client for the 6-digit code from their case page.</p>
      <Link href="/lawyer/cases#add-client" onClick={onNavigate} className="press mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-rule bg-sheet px-3 text-[0.8125rem] font-semibold text-ink hover:border-forest/40">
        <KeyRound className="size-4" aria-hidden /> Enter a code
      </Link>
    </div>
  );
}

function UserCard({ name, enrolment }: { name: string; enrolment: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-rule bg-paper p-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-forest-soft font-mono text-[0.75rem] font-semibold text-forest" aria-hidden>
        {initials(name)}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[0.875rem] font-semibold">{name}</span>
        <span className="label tnum block truncate text-[0.5625rem]">{enrolment}</span>
      </span>
      <SignOut icon />
    </div>
  );
}

function Crumbs() {
  const path = usePathname();
  const here = NAV.filter((n) => isActive(path, n.href)).at(-1);
  const deeper = here && path !== here.href;
  return (
    <div className="sticky top-0 z-30 hidden h-16 items-center gap-4 border-b border-rule bg-paper/90 px-10 backdrop-blur lg:flex">
      <nav aria-label="Breadcrumb" className="label flex min-w-0 shrink items-center gap-2">
        {here &&
          (deeper ? (
            <Link href={here.href} className="hover:text-ink">
              {here.label}
            </Link>
          ) : (
            <span className="text-ink" aria-current="page">
              {here.label}
            </span>
          ))}
        {deeper && (
          <>
            <span aria-hidden>/</span>
            <span id={TOPCRUMB_ID} className="truncate text-ink" aria-current="page" />
          </>
        )}
      </nav>
      <div id={TOPBAR_ID} className="ml-auto flex min-w-0 items-center justify-end gap-2" />
      <PageMicSlot />
    </div>
  );
}

export function LawyerShell({ name, enrolment, waiting, clients, children }: { name: string; enrolment: string; waiting: number; clients: ShellClient[]; children: React.ReactNode }) {
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const router = useRouter();
  const mac = useSyncExternalStore(noop, isMac, () => true);
  const shortcut = mac ? "⌘K" : "Ctrl K";
  const rail = useSyncExternalStore(subscribeRail, readRail, () => false);
  // Animate the width only after the first paint, never on load.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(t);
  }, []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPalette((o) => !o);
      }
      if (e.key === "\\" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setRail(!readRail());
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const go = (href: string) => {
    setPalette(false);
    router.push(href);
  };

  const finder = (
    <button
      type="button"
      onClick={() => setPalette(true)}
      aria-label={`Find a client (${shortcut})`}
      className="flex h-10 w-full items-center gap-3 rounded-lg border border-rule bg-paper px-3.5 text-[0.875rem] text-ink2 transition-colors duration-220 hover:border-forest/40 hover:text-ink"
    >
      <Search className="size-[1.0625rem] shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-left">Find a client…</span>
      <kbd className="shrink-0 rounded border border-rule bg-ledger px-1.5 font-mono text-[0.625rem] whitespace-nowrap">{shortcut}</kbd>
    </button>
  );

  return (
    <div className="flex min-h-dvh bg-paper" lang="en">
      <aside
        data-rail={rail}
        className={cn(
          "group/side sticky top-0 hidden h-dvh w-62 shrink-0 flex-col overflow-x-hidden overflow-y-auto border-r border-rule bg-sheet data-[rail=true]:w-18 lg:flex",
          settled && "transition-[width] duration-265 ease-(--ease-out)",
        )}
      >
        <div className="flex h-16 shrink-0 items-center px-5 group-data-[rail=true]/side:justify-center group-data-[rail=true]/side:px-0">
          <span className={FULL}>
            <Brand href="/lawyer" sub="For lawyers" />
          </span>
          <Link href="/lawyer" aria-label="Tareekh for lawyers, overview" className="display hidden size-9 place-items-center rounded-lg bg-forest text-[1.25rem] text-on-forest group-data-[rail=true]/side:grid">
            ता
          </Link>
        </div>
        <div className="px-3 pb-4">
          <span className={FULL}>{finder}</span>
          <button type="button" onClick={() => setPalette(true)} aria-label={`Find a client (${shortcut})`} title={`Find a client (${shortcut})`} className="hidden h-10 w-full place-items-center rounded-lg border border-rule bg-paper text-ink2 hover:text-ink group-data-[rail=true]/side:grid">
            <Search className="size-[1.0625rem]" aria-hidden />
          </button>
        </div>
        <NavList clients={clients.length} waiting={waiting} />
        <div className={cn("mt-4", FULL)}>
          <AddClientCard />
        </div>
        <div className="mt-auto space-y-2 p-3">
          <div className={FULL}>
            <UserCard name={name} enrolment={enrolment} />
          </div>
          <div className={FULL}>
            <VoiceLangPicker />
          </div>
          <div className="flex items-center gap-2 group-data-[rail=true]/side:flex-col">
            <div className={cn("min-w-0 flex-1", FULL)}>
              <ThemeSegments labels={THEME_LABELS} withText />
            </div>
            <span className="hidden group-data-[rail=true]/side:block">
              <SignOut icon />
            </span>
            <button
              type="button"
              onClick={() => setRail(!rail)}
              aria-label={rail ? `Open the sidebar (${mac ? "⌘" : "Ctrl"} \\)` : `Fold the sidebar (${mac ? "⌘" : "Ctrl"} \\)`}
              title={rail ? "Open the sidebar" : "Fold the sidebar"}
              className="press grid size-9 shrink-0 place-items-center rounded-lg text-ink2 hover:bg-ink/5 hover:text-ink"
            >
              {rail ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-paper/90 px-3 backdrop-blur lg:hidden">
          <button type="button" onClick={() => setMenu(true)} aria-label="Open menu" className="relative grid size-11 place-items-center rounded-lg hover:bg-ink/5">
            <Menu className="size-5" aria-hidden />
            {waiting > 0 && <span className="absolute top-2.5 right-2.5 size-2 rounded-full bg-marigold" aria-hidden />}
          </button>
          <Brand href="/lawyer" sub="For lawyers" />
          <button type="button" onClick={() => setPalette(true)} aria-label="Find a client" className="ml-auto grid size-11 place-items-center rounded-lg hover:bg-ink/5">
            <Search className="size-5" aria-hidden />
          </button>
          <PageMicSlot />
        </div>
        <Crumbs />
        <main className="@container/main mx-auto w-full max-w-[90rem] px-4 py-6 sm:px-6 sm:py-8 xl:px-10">{children}</main>
      </div>

      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="left" className="w-72 gap-0 overflow-y-auto bg-sheet p-0">
          <SheetTitle className="sr-only">Lawyer console menu</SheetTitle>
          <SheetDescription className="sr-only">Pages of the lawyer console</SheetDescription>
          <div className="flex h-16 items-center px-5">
            <Brand href="/lawyer" sub="For lawyers" />
          </div>
          <NavList clients={clients.length} waiting={waiting} onNavigate={() => setMenu(false)} />
          <div className="mt-4">
            <AddClientCard onNavigate={() => setMenu(false)} />
          </div>
          <div className="mt-auto space-y-2 p-3">
            <UserCard name={name} enrolment={enrolment} />
            <VoiceLangPicker />
            <ThemeSegments labels={THEME_LABELS} withText />
          </div>
        </SheetContent>
      </Sheet>

      <CommandDialog open={palette} onOpenChange={setPalette} title="Find a client" description="Jump to a client's case, or to a page" className="sm:max-w-xl">
        <CommandInput placeholder="Type a client's name, a case or a CNR…" />
        <CommandList className="max-h-[26rem]">
          <CommandEmpty>No client matches. Add one with the code from their case page.</CommandEmpty>
          {clients.length > 0 && (
            <CommandGroup heading="Clients">
              {clients.map((c) => (
                <CommandItem key={c.id} value={`${c.name} ${c.title} ${c.cnr}`} onSelect={() => go(`/lawyer/cases/${c.id}`)} className="gap-3 py-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-forest-soft font-mono text-[0.6875rem] font-semibold text-forest" aria-hidden>
                    {initials(c.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{c.name}</span>
                    <span className="block truncate font-mono text-[0.6875rem] text-ink2">{c.title || c.cnr}</span>
                  </span>
                  <ArrowRight aria-hidden className="text-ink2" />
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          <CommandGroup heading="Pages">
            {NAV.map((n) => (
              <CommandItem key={n.href} value={n.label} onSelect={() => go(n.href)} className="gap-3 py-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ledger text-ink2">
                  <n.icon aria-hidden />
                </span>
                <span className="flex-1 font-medium">{n.label}</span>
                <CommandShortcut>↵</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </div>
  );
}
