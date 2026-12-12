"use client";

import { Printer } from "lucide-react";

// Prints the page as it stands: the help page is something people take to
// the legal aid office, so a paper copy is one tap away.
export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="press inline-flex h-10 items-center gap-2 rounded-lg border bg-sheet px-3.5 text-sm font-medium text-ink hover:bg-ledger print:hidden">
      <Printer className="size-4" aria-hidden /> {label}
    </button>
  );
}
