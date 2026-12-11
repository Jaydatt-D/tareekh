"use client";

// The console's navigation: a sidebar on wide screens, a top bar with a
// slide-in menu on phones, and a ⌘K palette everywhere to jump to a page or
// straight to a case by its CNR.

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, BellRing, FolderOpen, Gauge, HandHelping, KeyRound, Menu, MessagesSquare, Mic, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { Brand } from "@/components/app/brand";
import { ThemeSegments } from "@/components/theme";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

const GROUPS = [
  {
    label: "Monitor",
    items: [
      { href: "/console", label: "Overview", icon: Gauge },
      { href: "/console/cases", label: "Cases", icon: FolderOpen },
      { href: "/console/conversations", label: "Conversations", icon: MessagesSquare },
    ],
  },
  {
    label: "Act",
    items: [
      { href: "/console/outbox", label: "Reminders", icon: BellRing },
      { href: "/console/assist", label: "Volunteer queue", icon: HandHelping },
    ],
  },
  {
    label: "Operate",
    items: [
      { href: "/console/system", label: "System", icon: Activity },
      { href: "/console/usage", label: "API usage", icon: KeyRound },
    ],
  },
];
const ITEMS = GROUPS.flatMap((g) => g.items);
const THEME_LABELS = { theme: "Theme", light: "Light", dark: "Dark", system: "Match device" };

function isActive(path: string, href: string) {
  return href === "/console" ? path === "/console" : path.startsWith(href);
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-5 px-3" aria-label="Console">
      {GROUPS.map((g) => (
        <div key={g.label}>
          <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">{g.label}</p>
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const active = isActive(path, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm font-medium",
                      active ? "bg-card text-ink shadow-soft ring-1 ring-border" : "text-ink/70 hover:bg-ink/5 hover:text-ink",
                    )}
                  >
                    <item.icon className={cn("size-4", active ? "text-stamp" : "text-ink/50")} aria-hidden />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SearchButton({ onOpen, className }: { onOpen: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn("flex h-9 items-center gap-2 rounded-lg border bg-card px-3 text-sm text-muted-foreground shadow-soft hover:text-ink", className)}
    >
      <Search className="size-4" aria-hidden />
      <span className="flex-1 text-left">Search or jump to…</span>
      <kbd className="hidden rounded border bg-muted px-1.5 font-sans text-[0.7rem] font-medium sm:inline">⌘K</kbd>
    </button>
  );
}

export function ConsoleShell({ children, banner }: { children: React.ReactNode; banner?: React.ReactNode }) {
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPalette((o) => !o);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const go = (href: string) => {
    setPalette(false);
    setQuery("");
    router.push(href);
  };
  const cnr = normalizeCnr(query);
  const cnrOk = query.trim().length >= 16 && isValidCnr(cnr);

  return (
    <div className="flex min-h-dvh bg-paper" lang="en">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-sidebar lg:flex">
        <div className="flex h-16 items-center px-5">
          <Brand href="/console" sub="Console" />
        </div>
        <div className="px-3 pb-4">
          <SearchButton onOpen={() => setPalette(true)} className="w-full" />
        </div>
        <div className="flex-1 overflow-y-auto">
          <NavList />
        </div>
        <div className="space-y-2 border-t p-3">
          <ThemeSegments labels={THEME_LABELS} />
          <Link href="/" className="flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-ink/70 hover:bg-ink/5 hover:text-ink">
            <Mic className="size-4 text-ink/50" aria-hidden /> Open the voice app
          </Link>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Phone top bar */}
        <div className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-paper/90 px-3 backdrop-blur lg:hidden">
          <button type="button" onClick={() => setMenu(true)} aria-label="Open menu" className="grid size-10 place-items-center rounded-lg hover:bg-ink/5">
            <Menu className="size-5" aria-hidden />
          </button>
          <Brand href="/console" sub="Console" />
          <button type="button" onClick={() => setPalette(true)} aria-label="Search" className="ml-auto grid size-10 place-items-center rounded-lg hover:bg-ink/5">
            <Search className="size-5" aria-hidden />
          </button>
        </div>
        {banner}
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">{children}</div>
      </div>

      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="left" className="w-72 gap-0 bg-sidebar p-0">
          <SheetTitle className="sr-only">Console menu</SheetTitle>
          <SheetDescription className="sr-only">Pages of the operator console</SheetDescription>
          <div className="flex h-16 items-center px-5">
            <Brand href="/console" sub="Console" />
          </div>
          <NavList onNavigate={() => setMenu(false)} />
          <div className="mt-auto space-y-2 border-t p-3">
            <ThemeSegments labels={THEME_LABELS} />
            <Link href="/" className="flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-ink/70 hover:bg-ink/5">
              <Mic className="size-4" aria-hidden /> Open the voice app
            </Link>
          </div>
        </SheetContent>
      </Sheet>

      <CommandDialog open={palette} onOpenChange={setPalette} title="Search the console" description="Jump to a page, or open a case by its CNR">
        <CommandInput placeholder="Type a page, or a 16-character CNR…" value={query} onValueChange={setQuery} />
        <CommandList>
          <CommandEmpty>Nothing matches. A CNR has 16 characters, like BRPT010012342023.</CommandEmpty>
          {cnrOk && (
            <CommandGroup heading="Case">
              <CommandItem value={`case ${query}`} onSelect={() => go(`/case/${cnr}?lang=en`)}>
                <FolderOpen aria-hidden /> Open case {cnr}
              </CommandItem>
            </CommandGroup>
          )}
          <CommandGroup heading="Pages">
            {ITEMS.map((item) => (
              <CommandItem key={item.href} value={item.label} onSelect={() => go(item.href)}>
                <item.icon aria-hidden /> {item.label}
              </CommandItem>
            ))}
            <CommandItem value="Voice app home" onSelect={() => go("/")}>
              <Mic aria-hidden /> Open the voice app
              <CommandShortcut>↗</CommandShortcut>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </div>
  );
}
