import type { Metadata } from "next";
import { Brand } from "@/components/app/brand";
import { JoinForm } from "@/components/lawyer/forms";
import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = { title: "Set your password · Tareekh for lawyers", robots: { index: false } };

export default function LawyerJoin() {
  return (
    <div className="grid min-h-dvh place-items-center bg-paper px-4" lang="en">
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <Brand href="/" sub="For lawyers" />
        </div>
        <JoinForm />
      </div>
      <Toaster position="bottom-right" />
    </div>
  );
}
