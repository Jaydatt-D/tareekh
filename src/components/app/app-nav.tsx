"use client";

// The app's header: the wordmark, the two places people go (My cases, Free
// legal help) and a menu for the rest. Labels follow the language the person
// chose: the voice app sets <html lang>, and this watches it.

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, BriefcaseBusiness, ChevronsUpDown, FolderOpen, Languages, LifeBuoy, Lock, LogOut, Menu, Plus, ShieldCheck, Info, LayoutDashboard, Mic, Moon, PanelLeftClose, PanelLeftOpen, Square, Sun, Type, Volume2 } from "lucide-react";
import type { Lang, PhraseLang } from "@/core/domain/types";
import { isLang, LANGS } from "@/core/i18n/languages";
import { OPEN_CHAT } from "@/components/app/chats";
import { me, signOut, type Me } from "@/components/app/me";
import { ACCOUNT_WORDS } from "@/core/i18n/account-words";
import { ui } from "@/core/i18n/ui";
import { cn } from "@/lib/utils";
import { Brand, BrandMark, Wordmark } from "@/components/app/brand";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { setTheme, THEME_ICONS, useTheme, type Theme } from "@/components/theme";
import { SlideMarker } from "@/components/ui/slide-marker";
import { LANG_CHOICES, LanguageSheet } from "@/components/app/language-sheet";
import { pageLang, setChosenLang, useChosenLang } from "@/components/app/app-lang";
import { ReadAloudRows, useLargeText, useReadPage } from "@/components/app/read-aloud";
import { UX_WORDS } from "@/core/i18n/ux-words";

function currentLang(): Lang {
  // Only a language a page has set; the root's lang="hi" is a placeholder.
  const fromDoc = pageLang();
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
  const [langOpen, setLangOpen] = useState(false);
  const path = usePathname();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const l = ui(lang);
  const reader = useReadPage(lang);
  const [large, setLarge] = useLargeText();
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
          {/* The narrowest phones keep the header to four buttons; Language is in the menu there. */}
          <LanguageSwitch lang={lang} variant="icon" open={langOpen} onOpenChange={setLangOpen} className="max-[379px]:hidden" />
          {/* Light / dark at a tap on wider screens; on phones it is in the menu. */}
          <ThemeButton label={l.theme} light={l.themeLight} dark={l.themeDark} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-11 rounded-lg" aria-label={l.more}>
                <Menu className="size-5" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl p-1.5">
              <AccountMenuItems lang={lang} />
              <DropdownMenuItem className="h-11 rounded-lg" onSelect={reader.toggle}>
                {reader.reading ? <Square aria-hidden /> : <Volume2 aria-hidden />} {reader.reading ? UX_WORDS[lang].stopReading : UX_WORDS[lang].readPage}
              </DropdownMenuItem>
              <DropdownMenuCheckboxItem className="h-11 rounded-lg" checked={large} onCheckedChange={(v) => setLarge(Boolean(v))} onSelect={(e) => e.preventDefault()}>
                <Type aria-hidden /> {UX_WORDS[lang].largerText}
              </DropdownMenuCheckboxItem>
              <DropdownMenuItem className="h-11 rounded-lg min-[380px]:hidden" onSelect={() => window.setTimeout(() => setLangOpen(true), 0)}>
                <Languages aria-hidden /> {l.chooseLanguage}
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="h-11 rounded-lg">
                <Link href="/how-it-works">
                  <Info aria-hidden /> {l.howItWorks}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="h-11 rounded-lg">
                <Link href="/lawyer">
                  <BriefcaseBusiness aria-hidden /> {l.lawyerLogin}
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

/* ---------- The sidebar folds to an icon rail (like the console's) ---------- */

const SIDE_KEY = "tareekh.app.sidebar";
type SidePref = "collapsed" | "expanded" | null;
const sideListeners = new Set<() => void>();
function readSidePref(): SidePref {
  try {
    const v = localStorage.getItem(SIDE_KEY);
    return v === "collapsed" || v === "expanded" ? v : null;
  } catch {
    return null;
  }
}
function writeSidePref(v: Exclude<SidePref, null>) {
  try {
    localStorage.setItem(SIDE_KEY, v);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  sideListeners.forEach((l) => l());
}
function subscribeSidePref(cb: () => void) {
  sideListeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    sideListeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
const noSub = () => () => {};

/**
 * Open or folded, as the person last chose (open by default, as on main).
 * "auto" until the browser has read the saved choice; the sidebar shows open
 * meanwhile, so nothing jumps on load for most people.
 */
function useSideRail() {
  const hydrated = useSyncExternalStore(
    noSub,
    () => true,
    () => false,
  );
  const pref = useSyncExternalStore(
    subscribeSidePref,
    readSidePref,
    () => null,
  );
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const collapsed: boolean | null = !hydrated ? null : pref === "collapsed";
  const toggle = useCallback(() => {
    writeSidePref(readSidePref() === "collapsed" ? "expanded" : "collapsed");
  }, []);
  // Ctrl/⌘ + \ folds and opens it, as in the console.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === "\\" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [toggle]);
  return { collapsed, toggle, settled };
}

/* Driven by data-state on the <aside> (group "side"): collapsed, or expanded/auto (open). */
const RAIL_HIDE = "group-data-[state=collapsed]/side:hidden";
const RAIL_SHOW = "hidden group-data-[state=collapsed]/side:flex";
const RAIL_FADE =
  "whitespace-nowrap transition-opacity duration-220 ease-(--ease-out) group-data-[state=collapsed]/side:opacity-0";

const SIDEBAR_WORDS: Record<Lang, { fold: string; open: string }> = {
  en: { fold: "Collapse sidebar", open: "Expand sidebar" },
  hi: { fold: "साइडबार छोटा करें", open: "साइडबार बड़ा करें" },
  mr: { fold: "साइडबार लहान करा", open: "साइडबार मोठा करा" },
  bn: { fold: "সাইডবার ছোট করুন", open: "সাইডবার বড় করুন" },
  ta: { fold: "பக்கப்பட்டியைச் சுருக்கு", open: "பக்கப்பட்டியை விரி" },
  te: { fold: "సైడ్‌బార్ చిన్నది చేయండి", open: "సైడ్‌బార్ పెద్దది చేయండి" },
  gu: { fold: "સાઇડબાર નાનો કરો", open: "સાઇડબાર મોટો કરો" },
  kn: { fold: "ಸೈಡ್‌ಬಾರ್ ಕಿರಿದಾಗಿಸಿ", open: "ಸೈಡ್‌ಬಾರ್ ವಿಸ್ತರಿಸಿ" },
  ml: { fold: "സൈഡ്ബാർ ചുരുക്കുക", open: "സൈഡ്ബാർ വികസിപ്പിക്കുക" },
  pa: { fold: "ਸਾਈਡਬਾਰ ਛੋਟਾ ਕਰੋ", open: "ਸਾਈਡਬਾਰ ਵੱਡਾ ਕਰੋ" },
};

/** A name beside an icon, only while the sidebar is a rail. Stays mounted so focus is kept. */
function RailTip({
  rail,
  label,
  children,
}: {
  rail: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      {rail && (
        <TooltipContent side="right" sideOffset={10}>
          {label}
        </TooltipContent>
      )}
    </Tooltip>
  );
}

/**
 * Laptops: the diary's left page. The wordmark, the four places to go, the
 * chats, and at the foot the language, the theme and the console. It folds
 * to an icon rail, so pages get the room.
 */
export function SiteSidebar() {
  const lang = useAppLang();
  const path = usePathname();
  const l = ui(lang);
  const { collapsed, toggle, settled } = useSideRail();
  const rail = collapsed === true;
  const words = SIDEBAR_WORDS[lang];
  const toggleLabel = rail ? words.open : words.fold;
  return (
    <aside
      id="app-sidebar"
      data-state={
        collapsed === null ? "auto" : collapsed ? "collapsed" : "expanded"
      }
      className={cn(
        "group/side sticky top-0 hidden h-dvh w-[16.5rem] shrink-0 flex-col overflow-hidden border-r bg-sheet lg:flex",
        "data-[state=collapsed]:w-[4.5rem]",
        settled &&
          "transition-[width] duration-330 ease-(--ease-out) motion-reduce:transition-none",
      )}
      lang={lang}
    >
      <div className="shrink-0 px-5 pt-6 pb-7">
        <Brand className={RAIL_HIDE} />
        <Link
          href="/"
          aria-label="Tareekh, home"
          className={cn("min-h-11 items-center rounded-lg", RAIL_SHOW)}
        >
          <BrandMark />
        </Link>
      </div>
      <nav aria-label={l.mainNav} className="px-3">
        <ul className="relative space-y-1">
          {/* The highlight glides to the page you open. */}
          <SlideMarker
            match='[aria-current="page"]'
            className="rounded-lg bg-forest-soft"
          />
          {SIDE_LINKS.map((item) => {
            const active = sideActive(path, item.href);
            return (
              <li key={item.href}>
                <RailTip rail={rail} label={l[item.key]}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    aria-label={rail ? l[item.key] : undefined}
                    className={cn(
                      "press relative z-[1] flex h-11 items-center gap-3 overflow-hidden rounded-lg px-3 text-[0.9375rem] text-ink/80 hover:bg-ledger/70 hover:text-ink [&_svg]:transition-transform [&_svg]:duration-220 hover:[&_svg]:scale-110",
                      active &&
                        "font-medium text-forest hover:bg-transparent hover:text-forest",
                    )}
                  >
                    <item.icon
                      className="size-[1.15rem] shrink-0"
                      aria-hidden
                    />
                    <span className={RAIL_FADE}>{l[item.key]}</span>
                  </Link>
                </RailTip>
              </li>
            );
          })}
        </ul>
      </nav>
      {/* Older chats open from the Chats button at the top of the conversation, not a second list here. */}
      <div className="flex-1" />
      {/* Folded: only the way to a new chat. */}
      <div className={cn("mt-6 flex-col px-3", RAIL_SHOW)}>
        <RailTip rail={rail} label={l.newChat}>
          <Link
            href="/"
            aria-label={l.newChat}
            onClick={() =>
              path === "/" && window.dispatchEvent(new CustomEvent(OPEN_CHAT))
            }
            className="press grid h-11 place-items-center rounded-lg text-ink2 hover:bg-ledger/70 hover:text-ink"
          >
            <Plus className="size-[1.15rem]" aria-hidden />
          </Link>
        </RailTip>
      </div>
      <div className={cn("mt-auto space-y-3 px-4 pt-4 pb-5", RAIL_HIDE)}>
        <AccountRow lang={lang} />
        <LanguageSwitch lang={lang} variant="row" />
        <ThemeWords
          labels={{
            theme: l.theme,
            light: l.themeLight,
            dark: l.themeDark,
            system: l.themeSystem,
          }}
        />
        <ReadAloudRows lang={lang} />
        <div className="space-y-0.5">
          <Link
            href="/lawyer"
            className="press flex h-10 items-center gap-2.5 rounded-lg px-2 text-[0.9375rem] text-ink/80 hover:bg-ledger/70 hover:text-ink"
          >
            <BriefcaseBusiness className="size-4 shrink-0" aria-hidden />{" "}
            <span className="truncate">{l.lawyerLogin}</span>
          </Link>
          <div className="flex items-center gap-1">
            <Link
              href="/console"
              className="press flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 text-[0.9375rem] text-ink/80 hover:bg-ledger/70 hover:text-ink"
            >
              <Lock className="size-4 shrink-0" aria-hidden />{" "}
              <span className="truncate">{l.console}</span>
            </Link>
            <button
              type="button"
              onClick={toggle}
              aria-label={toggleLabel}
              title={`${toggleLabel} (Ctrl \\)`}
              aria-expanded={!rail}
              aria-controls="app-sidebar"
              className="press grid size-10 shrink-0 place-items-center rounded-lg text-ink2 hover:bg-ledger/70 hover:text-ink"
            >
              <PanelLeftClose className="size-[1.1rem]" aria-hidden />
            </button>
          </div>
        </div>
      </div>
      <div
        className={cn(
          "mt-auto flex-col items-stretch gap-1.5 px-3 pt-4 pb-5",
          RAIL_SHOW,
        )}
      >
        <RailTip rail={rail} label={l.chooseLanguage}>
          <span className="grid place-items-center">
            <LanguageSwitch lang={lang} variant="icon" />
          </span>
        </RailTip>
        <ThemeCycle
          rail={rail}
          labels={{
            theme: l.theme,
            light: l.themeLight,
            dark: l.themeDark,
            system: l.themeSystem,
          }}
        />
        <RailTip rail={rail} label={l.lawyerLogin}>
          <Link
            href="/lawyer"
            aria-label={l.lawyerLogin}
            className="press grid h-11 place-items-center rounded-lg text-ink2 hover:bg-ledger/70 hover:text-ink"
          >
            <BriefcaseBusiness className="size-4" aria-hidden />
          </Link>
        </RailTip>
        <RailTip rail={rail} label={l.console}>
          <Link
            href="/console"
            aria-label={l.console}
            className="press grid h-11 place-items-center rounded-lg text-ink2 hover:bg-ledger/70 hover:text-ink"
          >
            <Lock className="size-4" aria-hidden />
          </Link>
        </RailTip>
        <RailTip rail={rail} label={toggleLabel}>
          <button
            type="button"
            onClick={toggle}
            aria-label={toggleLabel}
            aria-expanded={!rail}
            aria-controls="app-sidebar"
            className="press grid h-11 place-items-center rounded-lg text-ink2 hover:bg-ledger/70 hover:text-ink"
          >
            <PanelLeftOpen className="size-[1.1rem]" aria-hidden />
          </button>
        </RailTip>
      </div>
    </aside>
  );
}

/** Folded sidebar: one button that steps light → dark → device. */
function ThemeCycle({
  rail,
  labels,
}: {
  rail: boolean;
  labels: { theme: string } & Record<Theme, string>;
}) {
  const { theme } = useTheme();
  const order: Theme[] = ["light", "dark", "system"];
  const next = order[(order.indexOf(theme) + 1) % order.length];
  const Icon = THEME_ICONS[theme];
  const label = `${labels.theme}: ${labels[theme]} → ${labels[next]}`;
  return (
    <RailTip rail={rail} label={label}>
      <button
        type="button"
        onClick={() => setTheme(next)}
        aria-label={label}
        className="press grid h-11 place-items-center rounded-lg bg-ledger text-ink/75 hover:text-ink"
      >
        <Icon key={theme} className="swap-in size-[1.1rem]" aria-hidden />
      </button>
    </RailTip>
  );
}

/** Runs once the open sheet's history entry is gone (ResponsiveSheet steps back on close). */
function afterSheetCloses(run: () => void) {
  if (!(window.history.state as { tareekhSheet?: string } | null)?.tareekhSheet)
    return run();
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    run();
  };
  window.addEventListener("popstate", () => window.setTimeout(go, 0), {
    once: true,
  });
  window.setTimeout(go, 600);
}

/**
 * The language of the whole app, from anywhere: the sidebar's row on laptops,
 * a button in the header on phones. The choice is saved and every screen
 * follows it; a page that carries its language in the address (a case page,
 * Add a case) reloads in it, and help opens its page in that language.
 */
function LanguageSwitch({
  lang,
  variant,
  open: openProp,
  onOpenChange,
  className,
}: {
  lang: Lang;
  variant: "row" | "icon";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}) {
  const pinned = useChosenLang();
  const [openOwn, setOpenOwn] = useState(false);
  const open = openProp ?? openOwn;
  const setOpen = onOpenChange ?? setOpenOwn;
  const router = useRouter();
  const path = usePathname();
  const l = ui(lang);
  const name = pinned ? LANGS[pinned].native : l.autoLanguage;
  const pick = (next: PhraseLang | null) => {
    setChosenLang(next);
    if (!next) return;
    // The sheet took a history entry so Back closes it; it steps back as it
    // closes. Change the address only after that, or the step back undoes it.
    afterSheetCloses(() => {
      if (path === "/help" || path.startsWith("/help/"))
        return router.push(next === "en" ? "/help" : `/help/${next}`, {
          scroll: false,
        });
      const url = new URL(window.location.href);
      if (
        url.searchParams.has("lang") ||
        path.startsWith("/case/") ||
        path.startsWith("/cases")
      ) {
        url.searchParams.set("lang", next);
        router.replace(url.pathname + url.search + url.hash, { scroll: false });
      }
    });
  };
  return (
    <>
      {variant === "row" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label={`${l.chooseLanguage}: ${name}`}
          className="press group flex h-10 w-full items-center gap-2.5 rounded-lg border border-rule bg-paper px-2.5 text-left text-[0.9375rem] text-ink hover:border-forest/40 hover:bg-forest-soft/40"
        >
          <Languages
            className="size-4 shrink-0 text-forest transition-transform duration-220 group-hover:scale-110"
            aria-hidden
          />
          <span lang={pinned ?? undefined} className="min-w-0 flex-1 truncate">
            {name}
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-ink2" aria-hidden />
        </button>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          className={cn("size-11 rounded-lg text-ink/80", className)}
          aria-haspopup="dialog"
          aria-label={`${l.chooseLanguage}: ${name}`}
          title={l.chooseLanguage}
          onClick={() => setOpen(true)}
        >
          <Languages className="size-5" aria-hidden />
        </Button>
      )}
      <LanguageSheet
        open={open}
        onClose={() => setOpen(false)}
        lang={lang}
        pinned={pinned}
        langs={LANG_CHOICES}
        onPick={pick}
      />
    </>
  );
}

/** Light, dark or the device's choice, named in words: the sidebar's three segments. */
function ThemeWords({ labels }: { labels: { theme: string } & Record<Theme, string> }) {
  const { theme } = useTheme();
  return (
    <div role="radiogroup" aria-label={labels.theme} className="relative grid grid-cols-3 gap-1 rounded-lg bg-ledger p-1">
      {/* The thumb glides to the chosen theme. */}
      <SlideMarker match='[aria-checked="true"]' className="rounded-md bg-sheet shadow-soft" />
      {(["light", "dark", "system"] as const).map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={theme === t}
          aria-label={labels[t]}
          onClick={() => setTheme(t)}
          className={cn("press relative z-[1] h-8 truncate rounded-md px-1 text-[0.8125rem] text-ink2 hover:bg-ink/5 hover:text-ink", theme === t && "font-medium text-ink hover:bg-transparent")}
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

/** The signed-in person, read after the page has loaded (the cookie is the browser's). */
function useMe(): Me | null {
  const [who, setWho] = useState<Me | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setWho(me()), []);
  return who;
}

/** The sidebar: who is signed in, and Sign out. */
function AccountRow({ lang }: { lang: Lang }) {
  const who = useMe();
  if (!who) return null;
  const w = ACCOUNT_WORDS[lang];
  return (
    <div className="flex items-center gap-2.5 rounded-xl border bg-sheet px-2.5 py-2">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-forest-soft font-semibold text-forest">
        {who.name.trim().charAt(0).toLocaleUpperCase() || "?"}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="sr-only">{w.signedInAs} </span>
        <span className="block truncate text-[0.9375rem] font-medium text-ink">{who.name}</span>
        <span className="block truncate font-mono text-xs text-ink2">{who.id}</span>
      </span>
      <button type="button" onClick={() => void signOut()} aria-label={w.signOut} title={w.signOut} className="press grid size-9 shrink-0 place-items-center rounded-lg text-ink2 hover:bg-ledger/70 hover:text-ink">
        <LogOut className="size-4" aria-hidden />
      </button>
    </div>
  );
}

/** The phone menu: who is signed in, and Sign out, at the top. */
function AccountMenuItems({ lang }: { lang: Lang }) {
  const who = useMe();
  if (!who) return null;
  const w = ACCOUNT_WORDS[lang];
  return (
    <>
      <DropdownMenuLabel className="px-2 py-1.5 leading-tight">
        <span className="sr-only">{w.signedInAs} </span>
        <span className="block truncate text-sm font-medium text-ink">{who.name}</span>
        <span className="block truncate font-mono text-xs font-normal text-ink2">{who.id}</span>
      </DropdownMenuLabel>
      <DropdownMenuItem className="h-11 rounded-lg" onSelect={() => void signOut()}>
        <LogOut aria-hidden /> {w.signOut}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  );
}
