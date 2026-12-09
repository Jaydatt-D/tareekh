"use client";

// Header links in the language the person chose. The voice app sets <html lang>
// when the language changes; the nav follows it, so the menu never stays in
// English for someone who speaks Tamil.

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Lang } from "@/core/domain/types";
import { isLang } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { cn } from "@/lib/utils";

function currentLang(): Lang {
  const fromDoc = document.documentElement.lang;
  if (isLang(fromDoc)) return fromDoc;
  const saved = localStorage.getItem("tareekh.lang");
  return isLang(saved) ? saved : "en";
}

export function AppNav() {
  // English on the server and the first paint; the chosen language right after.
  const [lang, setLang] = useState<Lang>("en");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLang(currentLang());
    const watch = new MutationObserver(() => setLang(currentLang()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    return () => watch.disconnect();
  }, []);

  const l = ui(lang);
  return (
    <nav className="flex items-center gap-0.5 text-[0.9rem] font-medium sm:gap-1 sm:text-sm" aria-label="Main" lang={lang}>
      <NavLink href="/cases">{l.myCases}</NavLink>
      <NavLink href="/help">{l.legalHelp}</NavLink>
      <NavLink href="/how-it-works" className="hidden sm:inline-flex">
        {l.howItWorks}
      </NavLink>
      <NavLink href="/console" className="hidden md:inline-flex">
        {l.console}
      </NavLink>
    </nav>
  );
}

function NavLink({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("press inline-flex h-11 items-center rounded-full px-2.5 whitespace-nowrap text-ink/80 hover:bg-ink/5 hover:text-ink sm:px-3", className)}>
      {children}
    </Link>
  );
}
