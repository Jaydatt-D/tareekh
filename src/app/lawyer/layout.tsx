import type { Metadata } from "next";
import { Toaster } from "@/components/ui/sonner";
import { LawyerAuthPage, LawyerLogin } from "@/components/lawyer/forms";
import { LawyerShell } from "@/components/lawyer/shell";
import { currentLawyer } from "@/services/lawyer-auth";
import { ensureLawyerDemo } from "@/services/lawyer-demo";
import { lawyerSide, lawyerTotals } from "@/services/lawyer-service";
import { addDays, todayIst } from "@/core/speech/format";
import { LawyerVoiceActions } from "@/components/voice/lawyer-actions";
import { PageActionsProvider } from "@/components/voice/page-actions";
import { PageMic } from "@/components/voice/page-mic";
import { LiveRefresh } from "@/components/live-refresh";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const metadata: Metadata = { title: { default: "Lawyer console", template: "%s · Tareekh for lawyers" }, robots: { index: false } };
export const dynamic = "force-dynamic";

/** The groups a case is in, so "tomorrow's cases" or "this week's hearings" names them by voice. */
function groupsOf(c: { nextDate?: string; disposed: boolean }, tomorrow: string): string[] {
  if (c.disposed || !c.nextDate) return [];
  const today = todayIst();
  return [...(c.nextDate === tomorrow ? ["tomorrow"] : []), ...(c.nextDate >= today && c.nextDate <= addDays(today, 6) ? ["week"] : [])];
}

export default async function LawyerLayout({ children }: { children: React.ReactNode }) {
  await ensureLawyerDemo().catch(() => undefined);
  const lawyer = await currentLawyer();
  if (!lawyer)
    return (
      <>
        <LawyerAuthPage stats={await lawyerTotals().catch(() => undefined)}>
          <LawyerLogin />
        </LawyerAuthPage>
        <Toaster position="bottom-right" />
      </>
    );
  const [requests, cases] = await Promise.all([lawyerSide.requests(lawyer.id), lawyerSide.cases(lawyer.id)]);
  const waiting = requests.filter((r) => r.status === "pending").length;
  // "Show tomorrow's hearings", for the page mic.
  const tomorrow = addDays(todayIst(), 1);
  const due = cases.filter((c) => !c.disposed && c.nextDate === tomorrow);
  const tomorrowSaid = due.length ? `${due.length === 1 ? "One hearing" : `${due.length} hearings`} tomorrow: ${due.map((c) => `${c.clientName}, ${c.court}`).join("; ")}.` : "No hearings tomorrow.";
  return (
    <PageActionsProvider>
      <LiveRefresh scope="lawyer" />
      <LawyerShell name={lawyer.name} enrolment={lawyer.enrolment} waiting={waiting} clients={cases.map((c) => ({ id: c.id, name: c.clientName, title: c.title, cnr: c.cnr }))}>
        {children}
        <Toaster position="bottom-right" />
      </LawyerShell>
      <LawyerVoiceActions clients={cases.map((c) => ({ id: c.id, name: c.clientName, title: c.title, tags: groupsOf(c, tomorrow) }))} tomorrow={tomorrowSaid} />
      <PageMic lang="en" />
    </PageActionsProvider>
  );
}
