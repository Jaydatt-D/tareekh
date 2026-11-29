import type { Metadata } from "next";
import { MyCases } from "@/components/app/my-cases";

export const metadata: Metadata = { title: "My cases" };

export default function CasesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      <MyCases />
    </div>
  );
}
