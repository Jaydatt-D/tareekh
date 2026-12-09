import { Brand } from "@/components/app/brand";
import { AppNav } from "@/components/app/app-nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2.5 focus:font-semibold focus:text-white">
        Skip to content
      </a>
      {/* The station board: name in Devanagari over Latin, navy on signal yellow. */}
      <header className="sticky top-0 z-30 bg-paper/90 px-2.5 pt-2.5 pb-1 backdrop-blur-md sm:px-4">
        <div className="board mx-auto flex h-[4.25rem] max-w-6xl items-center justify-between gap-2 rounded-[1.1rem] pr-2.5 pl-5">
          <Brand onBoard />
          <AppNav />
        </div>
      </header>
      <main id="main" className="flex-1 pt-4">{children}</main>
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

