import type { Metadata } from "next";
import { Toaster } from "@/components/ui/sonner";
import { LawyerAuthPage, LawyerLogin } from "@/components/lawyer/forms";
import { LawyerShell } from "@/components/lawyer/shell";
import { currentLawyer } from "@/services/lawyer-auth";
import { ensureLawyerDemo } from "@/services/lawyer-demo";
import { lawyerSide, lawyerTotals } from "@/services/lawyer-service";

// A live court lookup can take a while (eCourts via Firecrawl waits up to 25 s).
export const maxDuration = 60;

export const metadata: Metadata = { title: { default: "Lawyer console", template: "%s · Tareekh for lawyers" }, robots: { index: false } };
export const dynamic = "force-dynamic";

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
  return (
    <LawyerShell name={lawyer.name} enrolment={lawyer.enrolment} waiting={waiting} clients={cases.map((c) => ({ id: c.id, name: c.clientName, title: c.title, cnr: c.cnr }))}>
      {children}
      <Toaster position="bottom-right" />
    </LawyerShell>
  );
}
