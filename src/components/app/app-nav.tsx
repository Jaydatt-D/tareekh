"use client";

// The app's header: the wordmark, the two places people go (My cases, Free
// legal help) and a menu for the rest. Labels follow the language the person
// chose: the voice app sets <html lang>, and this watches it.

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FolderOpen, LifeBuoy, Menu, Info, LayoutDashboard, Moon, Sun } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { isLang } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { cn } from "@/lib/utils";
import { Brand } from "@/components/app/brand";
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
    <header className={cn("sticky top-0 z-30 border-b bg-paper/85 backdrop-blur-xl transition-colors", scrolled ? "border-border" : "border-transparent")}>
      <div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between gap-1 px-3 sm:px-6">
        <Brand />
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

// On narrow phones the two links show as icons; the label stays as their name.
function NavLink({ href, children, icon, active }: { href: string; children: React.ReactNode; icon: React.ReactNode; active?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "press inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2 min-[420px]:px-3.5 text-[0.95rem] font-medium whitespace-nowrap text-ink/80 hover:bg-ink/5 hover:text-ink [&_svg]:size-[1.15rem]",
        active && "bg-ink/[0.06] text-ink",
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
    <footer className="border-t py-6 text-sm text-muted-foreground" lang={lang}>
      <div className="mx-auto flex max-w-[90rem] flex-wrap justify-between gap-3 px-4 sm:px-6">
        <p>{l.disclaimer}</p>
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
