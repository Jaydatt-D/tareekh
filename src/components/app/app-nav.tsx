"use client";

// The app's header: the wordmark, the two places people go (My cases, Free
// legal help) and a menu for the rest. Labels follow the language the person
// chose: the voice app sets <html lang>, and this watches it.

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, BriefcaseBusiness, FolderOpen, LifeBuoy, Lock, Menu, Plus, ShieldCheck, Info, LayoutDashboard, Mic, Moon, Sun } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { isLang, LANGS } from "@/core/i18n/languages";
import { chatsSnapshot, OPEN_CHAT, subscribeChats, type SavedChat } from "@/components/app/chats";
import { ui } from "@/core/i18n/ui";
import { cn } from "@/lib/utils";
import { Brand, Wordmark } from "@/components/app/brand";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { setTheme, THEME_ICONS, useTheme, type Theme } from "@/components/theme";

function currentLang(): Lang {
  const fromDoc = document.documentElement.lang;
  if (isLang(fromDoc)) return fromDoc;
  const saved = localStorage.getItem("tareekh.lang");
  return isLang(saved) ? saved : "en";
}

/** The chosen language, read after hydration (English on the server and first paint). */
export function useAppLang(): Lang {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLang(currentLang());
    const watch = new MutationObserver(() => setLang(currentLang()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    return () => watch.disconnect();
  }, []);
  return lang;
}

export function SiteHeader() {
  const lang = useAppLang();
  const path = usePathname();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const l = ui(lang);
  return (
    // Phones and tablets: the wordmark, the two places people go and a menu.
    // Laptops get the diary's sidebar instead (SiteSidebar).
    <header className={cn("sticky top-0 z-30 border-b bg-paper transition-colors lg:hidden", scrolled ? "border-border" : "border-transparent")}>
      <div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between gap-1 px-4 sm:px-6">
        <Link href="/" aria-label="Tareekh, home" className="flex min-h-11 items-center rounded-lg outline-offset-4">
          <Wordmark />
        </Link>
        <nav className="flex items-center gap-0.5 sm:gap-1" aria-label={l.mainNav} lang={lang}>
          <NavLink href="/cases" active={path === "/cases"} icon={<FolderOpen aria-hidden />}>
            {l.myCases}
          </NavLink>
          <NavLink href="/help" active={path === "/help" || path.startsWith("/help/")} icon={<LifeBuoy aria-hidden />}>
            {l.legalHelp}
          </NavLink>
          {/* Light / dark at a tap on wider screens; on phones it is in the menu. */}
          <ThemeButton label={l.theme} light={l.themeLight} dark={l.themeDark} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-11 rounded-lg" aria-label={l.more}>
                <Menu className="size-5" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5">
              <DropdownMenuItem asChild className="h-11 rounded-lg">
                <Link href="/how-it-works">
                  <Info aria-hidden /> {l.howItWorks}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="h-11 rounded-lg">
                <Link href="/console">
                  <LayoutDashboard aria-hidden /> {l.console}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">{l.theme}</DropdownMenuLabel>
              <ThemeChoices labels={{ light: l.themeLight, dark: l.themeDark, system: l.themeSystem }} />
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
      </div>
    </header>
  );
}

const SIDE_LINKS = [
  { href: "/", icon: Mic, key: "ask" },
  { href: "/cases", icon: FolderOpen, key: "myCases" },
  { href: "/help", icon: BookOpen, key: "legalHelp" },
  { href: "/how-it-works", icon: Info, key: "howItWorks" },
] as const;

function sideActive(path: string, href: string) {
  if (href === "/") return path === "/";
  if (href === "/cases") return path === "/cases" || path.startsWith("/cases/") || path.startsWith("/case/");
  return path === href || path.startsWith(`${href}/`);
}

/**
 * Laptops: the diary's left page. The wordmark, the four places to go, and at
 * the foot the theme (named, not iconic) and the way to the operator console.
 */
export function SiteSidebar() {
  const lang = useAppLang();
  const path = usePathname();
  const l = ui(lang);
  return (
    <aside className="sticky top-0 hidden h-dvh w-[16.5rem] shrink-0 flex-col border-r bg-sheet lg:flex" lang={lang}>
      <div className="px-5 pt-6 pb-7">
        <Brand />
      </div>
      <nav aria-label={l.mainNav} className="px-3">
        <ul className="space-y-1">
          {SIDE_LINKS.map((item) => {
            const active = sideActive(path, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "press flex h-11 items-center gap-3 rounded-lg px-3 text-[0.9375rem] text-ink/80 hover:bg-ledger/70 hover:text-ink",
                    active && "bg-forest-soft font-medium text-forest hover:bg-forest-soft hover:text-forest",
                  )}
                >
                  <item.icon className="size-[1.15rem] shrink-0" aria-hidden />
                  {l[item.key]}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <SideChats lang={lang} label={l.chats} newLabel={l.newChat} onHome={path === "/"} />
      <div className="mt-auto space-y-3 px-4 pt-4 pb-5">
        <ThemeWords labels={{ theme: l.theme, light: l.themeLight, dark: l.themeDark, system: l.themeSystem }} />
        <Link href="/console" className="flex h-10 items-center gap-2.5 rounded-lg px-2 text-[0.9375rem] text-ink/80 hover:bg-ledger/70 hover:text-ink">
          <Lock className="size-4 shrink-0" aria-hidden /> {l.console}
        </Link>
      </div>
    </aside>
  );
}

/**
 * The conversations kept on this device, newest first, under the nav: one tap
 * reopens one (on the home screen in place; elsewhere by going home with it).
 */
function SideChats({ lang, label, newLabel, onHome }: { lang: Lang; label: string; newLabel: string; onHome: boolean }) {
  const raw = useSyncExternalStore(subscribeChats, chatsSnapshot, () => "[]");
  const chats = useMemo(() => {
    try {
      const all = JSON.parse(raw) as SavedChat[];
      return Array.isArray(all) ? all.filter((c) => c && typeof c.id === "string").slice(0, 8) : [];
    } catch {
      return [];
    }
  }, [raw]);
  const [now] = useState(() => Date.now());
  const when = (iso: string) => {
    const d = new Date(iso);
    const days = Math.floor((now - d.getTime()) / 86_400_000);
    const fmt = new Intl.DateTimeFormat(LANGS[lang].bcp47, days < 1 ? { hour: "numeric", minute: "2-digit" } : days < 7 ? { weekday: "short" } : { day: "numeric", month: "short" });
    return fmt.format(d);
  };
  const open = (id?: string) => window.dispatchEvent(new CustomEvent(OPEN_CHAT, { detail: id }));
  return (
    <section aria-label={label} className="mt-7 flex min-h-0 flex-1 flex-col px-3">
      <div className="flex items-center justify-between px-3 pb-1.5">
        <h2 className="label">{label}</h2>
        {onHome ? (
          <button type="button" onClick={() => open()} aria-label={newLabel} className="press grid size-8 place-items-center rounded-md text-ink2 hover:bg-ledger hover:text-ink">
            <Plus className="size-4" aria-hidden />
          </button>
        ) : (
          <Link href="/" aria-label={newLabel} className="press grid size-8 place-items-center rounded-md text-ink2 hover:bg-ledger hover:text-ink">
            <Plus className="size-4" aria-hidden />
          </Link>
        )}
      </div>
      {chats.length > 0 && (
        <ul className="-mx-0.5 min-h-0 space-y-0.5 overflow-y-auto px-0.5 [scrollbar-width:thin]">
          {chats.map((c) => {
            const body = (
              <>
                <span lang={c.lang} className="block truncate text-[0.9375rem] text-ink">
                  {c.title || "…"}
                </span>
                <span className="label mt-0.5 block text-[0.625rem]" suppressHydrationWarning>
                  {when(c.updatedAt)}
                </span>
              </>
            );
            const cls = "press block w-full rounded-lg px-3 py-2 text-left hover:bg-ledger/70";
            return (
              <li key={c.id}>
                {onHome ? (
                  <button type="button" onClick={() => open(c.id)} className={cls}>
                    {body}
                  </button>
                ) : (
                  <Link href={`/?chat=${encodeURIComponent(c.id)}`} className={cls}>
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Light, dark or the device's choice, named in words: the sidebar's three segments. */
function ThemeWords({ labels }: { labels: { theme: string } & Record<Theme, string> }) {
  const { theme } = useTheme();
  return (
    <div role="radiogroup" aria-label={labels.theme} className="grid grid-cols-3 gap-1 rounded-lg bg-ledger p-1">
      {(["light", "dark", "system"] as const).map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={theme === t}
          aria-label={labels[t]}
          onClick={() => setTheme(t)}
          className={cn("press h-8 truncate rounded-md px-1 text-[0.8125rem] text-ink2 hover:text-ink", theme === t && "bg-sheet font-medium text-ink shadow-soft")}
        >
          {t === "system" ? "Auto" : labels[t]}
        </button>
      ))}
    </div>
  );
}

/**
 * Phones, away from the home screen: a floating dock in the thumb zone with
 * the diary, the mic (back to asking) and your cases. The home screen has its
 * own mic in the input bar, so the dock stays off there.
 */
export function MobileDock() {
  const lang = useAppLang();
  const path = usePathname();
  const l = ui(lang);
  if (path === "/") return null;
  const casesActive = sideActive(path, "/cases");
  return (
    <nav aria-label={l.mainNav} lang={lang} className="pointer-events-none sticky bottom-0 z-30 flex justify-center px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.9rem)] lg:hidden">
      <div className="pointer-events-auto flex items-center gap-2 rounded-full border bg-sheet/95 p-1.5 shadow-float backdrop-blur">
        <Link href="/" className="press flex h-14 w-20 flex-col items-center justify-center gap-0.5 rounded-full text-[0.75rem] text-ink2 hover:text-ink">
          <BookOpen className="size-5" aria-hidden />
          {l.ask}
        </Link>
        <Link href="/" aria-label={l.tapToSpeak} className="press grid size-[3.75rem] place-items-center rounded-full bg-forest text-on-forest shadow-soft">
          <Mic className="size-6" aria-hidden />
        </Link>
        <Link
          href="/cases"
          aria-current={casesActive ? "page" : undefined}
          className={cn("press flex h-14 w-20 flex-col items-center justify-center gap-0.5 rounded-full text-[0.75rem] text-ink2 hover:text-ink", casesActive && "font-medium text-ink")}
        >
          <BriefcaseBusiness className="size-5" aria-hidden />
          {l.myCases}
        </Link>
      </div>
    </nav>
  );
}

// On narrow phones the two links show as icons; the label stays as their name.
function NavLink({ href, children, icon, active }: { href: string; children: React.ReactNode; icon: React.ReactNode; active?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "press inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2 min-[420px]:px-3.5 text-[0.95rem] font-medium whitespace-nowrap text-ink/80 hover:bg-ledger/70 hover:text-ink [&_svg]:size-[1.15rem]",
        active && "bg-forest-soft text-forest",
      )}
    >
      <span className="text-muted-foreground min-[420px]:hidden">{icon}</span>
      <span className="max-[419px]:sr-only">{children}</span>
    </Link>
  );
}

/** One tap between light and dark (from "system", to the opposite of what shows now). */
function ThemeButton({ label, light, dark }: { label: string; light: string; dark: string }) {
  const { resolved } = useTheme();
  const Icon = resolved === "dark" ? Sun : Moon;
  return (
    <Button
      variant="ghost"
      size="icon"
      className="hidden size-11 rounded-lg text-ink/80 sm:inline-flex"
      aria-label={`${label}: ${resolved === "dark" ? dark : light}`}
      title={resolved === "dark" ? light : dark}
      onClick={() => setTheme(resolved === "dark" ? "light" : "dark")}
    >
      <Icon key={resolved} className="swap-in size-5" aria-hidden />
    </Button>
  );
}

function ThemeChoices({ labels }: { labels: Record<Theme, string> }) {
  const { theme } = useTheme();
  return (
    <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)}>
      {(["light", "dark", "system"] as const).map((t) => {
        const Icon = THEME_ICONS[t];
        return (
          <DropdownMenuRadioItem key={t} value={t} className="h-10 rounded-lg" onSelect={(e) => e.preventDefault()}>
            <Icon aria-hidden /> {labels[t]}
          </DropdownMenuRadioItem>
        );
      })}
    </DropdownMenuRadioGroup>
  );
}

/** The footer, left off the home screen, where the input bar sits at the bottom. */
export function SiteFooter() {
  const path = usePathname();
  const lang = useAppLang();
  const l = ui(lang);
  if (path === "/") return null;
  return (
    <footer className="border-t border-rule py-6 text-sm text-ink2" lang={lang}>
      <div className="mx-auto flex max-w-[90rem] flex-wrap justify-between gap-3 px-4 sm:px-6 lg:px-10">
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> {l.disclaimer}
        </p>
        <p>
          {l.legalHelp}:{" "}
          <a href="tel:15100" className="tnum font-semibold text-seal hover:underline">
            15100
          </a>{" "}
          ({l.lsa})
        </p>
      </div>
    </footer>
  );
}
