import type { Metadata } from "next";
import { AddCase } from "@/components/app/add-case";
import { RequireAccount } from "@/components/app/require-account";
import { isLang } from "@/core/i18n/languages";

export const metadata: Metadata = { title: "Add my case" };

// Who is signed in decides whose case this is: never prerendered.
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ lang?: string }> };

export default async function AddCasePage({ searchParams }: Props) {
  const { lang } = await searchParams;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-16 sm:px-6 sm:pt-8 lg:px-10">
      <RequireAccount lang={isLang(lang) ? lang : undefined}>
        <AddCase lang={isLang(lang) ? lang : undefined} />
      </RequireAccount>
    </div>
  );
}
