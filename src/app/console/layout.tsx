import type { Metadata } from "next";
import { headers } from "next/headers";
import { hasConsoleAccess } from "@/platform/http";
import { ConsoleShell } from "@/components/console/console-nav";
import { ConsoleLogin } from "@/components/console/console-login";
import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = { title: { default: "Console", template: "%s · Tareekh console" } };
export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const cookie = (await headers()).get("cookie");
  if (!hasConsoleAccess(cookie)) return <ConsoleLogin />;
  return (
    <ConsoleShell>
      {children}
      <Toaster position="bottom-right" />
    </ConsoleShell>
  );
}
