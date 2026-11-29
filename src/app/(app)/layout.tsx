import Link from "next/link";
import { Brand } from "@/components/app/brand";
import { cn } from "@/lib/utils";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4">
          <Brand sub="Your court case, in your language" />
          <nav className="flex items-center gap-0.5 text-[0.82rem] font-medium sm:gap-1 sm:text-sm" aria-label="Main">
            <NavLink href="/cases">My cases</NavLink>
            <NavLink href="/help">Legal help</NavLink>
            <NavLink href="/how-it-works" className="hidden sm:inline-flex">
              How it works
            </NavLink>
            <NavLink href="/console" className="hidden md:inline-flex">
              Console
            </NavLink>
          </nav>
        </div>
      </header>
      <main className="flex-1 pt-6">{children}</main>
      <footer className="hidden border-t py-6 text-sm text-muted-foreground lg:block">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-4">
          <p>Tareekh explains what has happened in a case. It does not give legal advice.</p>
          <p>
            Free legal help: <a href="tel:15100" className="tnum font-semibold text-seal hover:underline">15100</a> (Legal Services Authority)
          </p>
        </div>
      </footer>
    </div>
  );
}

function NavLink({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex h-9 items-center rounded-full px-2.5 whitespace-nowrap text-ink/80 hover:bg-ink/5 hover:text-ink sm:px-3", className)}>
      {children}
    </Link>
  );
}
