import Link from "next/link";
import { Scale } from "lucide-react";

export function Brand({ sub = true }: { sub?: boolean }) {
  return (
    <Link href="/" className="group flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/30 transition-transform group-hover:-rotate-6">
        <Scale className="size-5" aria-hidden />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-[1.05rem] font-semibold tracking-tight">Tareekh</span>
        {sub && <span className="mt-0.5 text-xs text-muted-foreground">तारीख़ · your case, your language</span>}
      </span>
    </Link>
  );
}

export function SiteHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/75 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
        <Brand />
        <div className="flex items-center gap-1.5">{children}</div>
      </div>
    </header>
  );
}
