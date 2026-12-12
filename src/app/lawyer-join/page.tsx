import type { Metadata } from "next";
import { JoinForm, LawyerAuthPage } from "@/components/lawyer/forms";
import { Toaster } from "@/components/ui/sonner";
import { lawyerTotals } from "@/services/lawyer-service";

export const metadata: Metadata = { title: "Set your password · Tareekh for lawyers", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LawyerJoin() {
  return (
    <>
      <LawyerAuthPage stats={await lawyerTotals().catch(() => undefined)}>
        <JoinForm />
      </LawyerAuthPage>
      <Toaster position="bottom-right" />
    </>
  );
}
