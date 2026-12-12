import type { Metadata } from "next";
import { MyCases } from "@/components/app/my-cases";

export const metadata: Metadata = { title: "My cases" };

export default function CasesPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-16 sm:px-6 sm:pt-10 lg:px-10">
      <MyCases />
    </div>
  );
}
