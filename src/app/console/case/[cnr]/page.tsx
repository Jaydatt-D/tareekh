// A case opened from the console: the court record only, read-only, inside the
// console (behind its sign-in). Nobody's own updates, reminders or chats, and
// nothing in it leads into a person's side of the app.

import type { Metadata } from "next";
import CasePage, { generateMetadata as caseMetadata } from "@/app/(app)/case/[cnr]/page";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PageActionsProvider } from "@/components/voice/page-actions";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ cnr: string }>; searchParams: Promise<{ lang?: string; tab?: string }> };

const asRecord = async (searchParams: Props["searchParams"]) => {
  const { lang, tab } = await searchParams;
  return { lang: lang ?? "en", tab, view: "record", console: "1" };
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  return caseMetadata({ params, searchParams: asRecord(searchParams) });
}

export default function ConsoleCase({ params, searchParams }: Props) {
  return (
    <TooltipProvider delayDuration={300}>
      <PageActionsProvider>
        <CasePage params={params} searchParams={asRecord(searchParams)} />
      </PageActionsProvider>
    </TooltipProvider>
  );
}
