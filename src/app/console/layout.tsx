import type { Metadata } from "next";
import { headers } from "next/headers";
import { hasConsoleAccess, consoleLocked } from "@/platform/http";
import { ConsoleShell } from "@/components/console/console-nav";
import { ConsoleLogin } from "@/components/console/console-login";
import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = { title: { default: "Console", template: "%s · Tareekh console" } };
export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const cookie = (await headers()).get("cookie");
  if (!hasConsoleAccess(cookie)) return <ConsoleLogin />;
  return (
    <ConsoleShell
      banner={
        !consoleLocked() && (
          <p className="border-b bg-amber-soft px-4 py-2 text-sm text-amber-ink sm:px-8">
            Demo mode: the console is open to anyone. Set <code className="font-semibold">CONSOLE_PASSWORD</code> to require a password.
          </p>
        )
      }
    >
      {children}
      <Toaster position="bottom-right" />
    </ConsoleShell>
  );
}
