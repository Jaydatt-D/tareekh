import type { Metadata } from "next";
import { Toaster } from "@/components/ui/sonner";
import { LawyerLogin } from "@/components/lawyer/forms";
import { LawyerShell } from "@/components/lawyer/shell";
import { currentLawyer } from "@/services/lawyer-auth";
import { ensureLawyerDemo } from "@/services/lawyer-demo";
import { lawyerSide } from "@/services/lawyer-service";

export const metadata: Metadata = { title: { default: "Lawyer console", template: "%s · Tareekh for lawyers" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LawyerLayout({ children }: { children: React.ReactNode }) {
  await ensureLawyerDemo().catch(() => undefined);
  const lawyer = await currentLawyer();
  if (!lawyer)
    return (
      <>
        <LawyerLogin />
        <Toaster position="bottom-right" />
      </>
    );
  const waiting = (await lawyerSide.requests(lawyer.id)).filter((r) => r.status === "pending").length;
  return (
    <LawyerShell name={lawyer.name} enrolment={lawyer.enrolment} waiting={waiting}>
      {children}
      <Toaster position="bottom-right" />
    </LawyerShell>
  );
}
