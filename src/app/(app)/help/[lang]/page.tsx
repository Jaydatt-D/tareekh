import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HelpView } from "@/components/pages/help-view";
import { LANG_CODES } from "@/core/domain/types";
import { isLang } from "@/core/i18n/languages";

export const metadata: Metadata = { title: "Free legal help" };
export const dynamicParams = false;

export function generateStaticParams() {
  return LANG_CODES.filter((l) => l !== "en").map((lang) => ({ lang }));
}

export default async function HelpInLanguage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <HelpView lang={lang} />;
}
