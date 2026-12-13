import { MobileDock, SiteFooter, SiteHeader, SiteSidebar } from "@/components/app/app-nav";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppVoiceActions } from "@/components/voice/app-actions";
import { PageActionsProvider } from "@/components/voice/page-actions";
import { AppPageMic } from "@/components/voice/app-page-mic";
import { LiveRefresh } from "@/components/live-refresh";
import { OfflinePages } from "@/components/app/offline-pages";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider delayDuration={300}>
      <PageActionsProvider>
      {/* --header-h: what sticky things sit under (the phone header; nothing on laptops). */}
      <div className="flex min-h-dvh [--header-h:4rem] lg:[--header-h:0px]">
        <SiteSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2.5 focus:font-semibold focus:text-paper">
          Skip to content
        </a>
          <SiteHeader />
          {/* @container/main: pages lay out by the room beside the sidebar, not by the window. */}
          <main id="main" className="@container/main flex min-w-0 flex-1 flex-col *:w-full">
            {children}
          </main>
          <SiteFooter />
          <MobileDock />
        </div>
      </div>
      <Toaster position="top-center" />
      <LiveRefresh scope="person" />
      <OfflinePages />
      {/* Voice on every page; the chat at / has its own mic. */}
      <AppVoiceActions />
      <AppPageMic />
      </PageActionsProvider>
    </TooltipProvider>
  );
}
