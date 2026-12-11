import { SiteFooter, SiteHeader } from "@/components/app/app-nav";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2.5 focus:font-semibold focus:text-white">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex min-w-0 flex-1 flex-col *:w-full">
          {children}
        </main>
        <SiteFooter />
      </div>
      <Toaster position="top-center" />
    </TooltipProvider>
  );
}
