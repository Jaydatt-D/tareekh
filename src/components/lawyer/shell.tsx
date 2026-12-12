"use client";

// The lawyer console's frame: a sidebar on wide screens, a scrolling tab row
// on phones.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BellRing, BriefcaseBusiness, FileClock, HandHelping, LayoutDashboard } from "lucide-react";
import { Brand } from "@/components/app/brand";
import { SignOut } from "@/components/lawyer/forms";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/lawyer", label: "Overview", icon: LayoutDashboard },
  { href: "/lawyer/cases", label: "Clients' cases", icon: BriefcaseBusiness },
  { href: "/lawyer/requests", label: "Updates sent", icon: FileClock },
  { href: "/lawyer/reminders", label: "Reminders", icon: BellRing },
  { href: "/lawyer/volunteer", label: "Volunteer queue", icon: HandHelping },
];

export function LawyerShell({ name, enrolment, waiting, children }: { name: string; enrolment: string; waiting: number; children: React.ReactNode }) {
  const path = usePathname();
  const active = (href: string) => (href === "/lawyer" ? path === href : path.startsWith(href));
  return (
    <div className="flex min-h-dvh bg-paper" lang="en">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-rule bg-sheet lg:flex">
        <div className="flex h-16 items-center px-5">
          <Brand href="/lawyer" sub="For lawyers" />
        </div>
        <nav aria-label="Lawyer console" className="flex-1 space-y-1 px-3">
          <p className="label flex h-6 items-center px-3">Your practice</p>
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active(n.href) ? "page" : undefined}
              className={cn("flex h-11 items-center gap-3 rounded-lg px-3 text-[0.9375rem] font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink", active(n.href) && "bg-forest-soft font-semibold text-forest")}
            >
              <n.icon className="size-[1.15rem]" aria-hidden />
              <span className="flex-1">{n.label}</span>
              {n.href === "/lawyer/requests" && waiting > 0 && <span className="tnum rounded-full bg-marigold px-2 text-xs font-semibold text-on-marigold">{waiting}</span>}
            </Link>
          ))}
        </nav>
        <div className="m-3 rounded-xl border bg-paper p-3.5">
          <p className="truncate font-semibold">{name}</p>
          <p className="label tnum truncate">{enrolment}</p>
          <div className="-ml-3 mt-1">
            <SignOut />
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 border-b bg-paper/95 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Brand href="/lawyer" sub="For lawyers" />
            <SignOut />
          </div>
          <nav aria-label="Lawyer console" className="flex gap-1 overflow-x-auto px-3 pb-2">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active(n.href) ? "page" : undefined}
                className={cn("flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted-foreground", active(n.href) && "bg-forest-soft text-forest")}
              >
                <n.icon className="size-4" aria-hidden /> {n.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}
