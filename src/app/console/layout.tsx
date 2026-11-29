import type { Metadata } from "next";
import { headers } from "next/headers";
import { hasConsoleAccess, consoleLocked } from "@/platform/http";
import { Brand } from "@/components/app/brand";
import { ConsoleNav } from "@/components/console/console-nav";
import { ConsoleLogin } from "@/components/console/console-login";

export const metadata: Metadata = { title: { default: "Console", template: "%s · Tareekh console" } };
export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const cookie = (await headers()).get("cookie");
  if (!hasConsoleAccess(cookie)) return <ConsoleLogin />;
  return (
    <div className="flex min-h-dvh flex-col bg-[#f1f3f8] lg:flex-row" lang="en">
      <aside className="border-b bg-white lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0">
        <div className="flex h-16 items-center px-4">
          <Brand href="/console" sub="Operator console" />
        </div>
        <ConsoleNav />
      </aside>
      <div className="min-w-0 flex-1">
        {!consoleLocked() && (
          <p className="border-b bg-amber-soft px-6 py-2 text-sm text-amber">
            Demo mode: the console is open to anyone. Set <code className="font-semibold">CONSOLE_PASSWORD</code> to require a password.
          </p>
        )}
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</div>
      </div>
    </div>
  );
}
