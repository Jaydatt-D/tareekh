"use client";

// Search boxes and dropdown filters that keep their state in the URL, so a
// filtered table can be shared, reloaded and exported as it is.

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Copy, ExternalLink, Filter, Loader2, MoreHorizontal, Search } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

function useParam() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    start(() => router.replace(`${path}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  return { params, set, pending };
}

/** A search box that filters as you type (after a short pause). */
export function SearchBox({ name = "q", placeholder, label, className }: { name?: string; placeholder: string; label: string; className?: string }) {
  const { params, set, pending } = useParam();
  const [value, setValue] = useState(params.get(name) ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <label className={cn("relative flex h-9 min-w-0 items-center", className)}>
      <span className="sr-only">{label}</span>
      {pending ? <Loader2 className="absolute left-3 size-4 animate-spin text-ink2" aria-hidden /> : <Search className="absolute left-3 size-4 text-ink2" aria-hidden />}
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => set(name, v.trim()), 250);
        }}
        className="h-9 w-full rounded-lg border border-rule bg-sheet pr-3 pl-9 text-[0.875rem] placeholder:text-ink2/80 focus-visible:border-forest focus-visible:ring-2 focus-visible:ring-forest/20 focus-visible:outline-none"
      />
    </label>
  );
}

/** A native select styled as a toolbar dropdown; changing it updates the URL. */
export function SelectFilter({ name, label, options, icon = false }: { name: string; label: string; options: { value: string; label: string }[]; icon?: boolean }) {
  const { params, set } = useParam();
  return (
    <label className="relative inline-flex h-9 items-center">
      <span className="sr-only">{label}</span>
      {icon && <Filter className="pointer-events-none absolute left-3 size-3.5 text-ink2" aria-hidden />}
      <select
        value={params.get(name) ?? ""}
        onChange={(e) => set(name, e.target.value)}
        className={cn("h-9 appearance-none rounded-lg border border-rule bg-sheet pr-8 text-[0.8125rem] font-medium text-ink hover:border-forest/40 focus-visible:border-forest focus-visible:outline-none", icon ? "pl-8" : "pl-3")}
      >
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg viewBox="0 0 12 12" className="pointer-events-none absolute right-3 size-3 text-ink2" aria-hidden>
        <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </label>
  );
}

/** The "…" menu at the end of a case row. */
export function CaseRowMenu({ cnr, title }: { cnr: string; title: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="press grid size-8 place-items-center rounded-lg text-ink2 hover:bg-ink/5 hover:text-ink" aria-label={`More for ${title}`}>
        <MoreHorizontal className="size-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <a href={`/case/${cnr}?lang=en&view=record`}>
            <ExternalLink aria-hidden /> Open the case page
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            void navigator.clipboard?.writeText(cnr).then(
              () => toast.success("CNR copied"),
              () => toast.error("Couldn't copy"),
            );
          }}
        >
          <Copy aria-hidden /> Copy CNR
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
