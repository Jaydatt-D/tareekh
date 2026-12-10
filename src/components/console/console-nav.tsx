"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BellRing, FolderOpen, Gauge, HandHelping, KeyRound, MessagesSquare, Mic } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/console", label: "Overview", icon: Gauge },
  { href: "/console/cases", label: "Cases", icon: FolderOpen },
  { href: "/console/outbox", label: "Reminders", icon: BellRing },
  { href: "/console/conversations", label: "Conversations", icon: MessagesSquare },
  { href: "/console/assist", label: "Volunteer queue", icon: HandHelping },
  { href: "/console/system", label: "System", icon: Activity },
  { href: "/console/usage", label: "API usage", icon: KeyRound },
];

export function ConsoleNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-0" aria-label="Console">
      {ITEMS.map((item) => {
        const active = item.href === "/console" ? path === "/console" : path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap",
              active ? "bg-stamp-soft text-stamp" : "text-ink/75 hover:bg-ink/5 hover:text-ink",
            )}
          >
            <item.icon className="size-4" aria-hidden />
            {item.label}
          </Link>
        );
      })}
      <Link href="/" className="mt-2 flex h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-ink/75 hover:bg-ink/5 lg:mt-6">
        <Mic className="size-4" aria-hidden />
        Open the voice app
      </Link>
    </nav>
  );
}
