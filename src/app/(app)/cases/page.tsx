import type { Metadata } from "next";
import { MyCases } from "@/components/app/my-cases";
import { RequireAccount } from "@/components/app/require-account";
import { isLang } from "@/core/i18n/languages";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "My cases" };

export default async function CasesPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  return (
    <RequireAccount lang={isLang(lang) ? lang : undefined}>
      <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-16 sm:px-6 sm:pt-10 lg:px-10">
        <MyCases />
      </div>
    </RequireAccount>
  );
}
