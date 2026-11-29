import Link from "next/link";
import { BrandMark } from "@/components/app/brand";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="max-w-md text-center">
        <BrandMark className="mx-auto size-12" />
        <h1 className="mt-4 text-2xl font-semibold">This page or case could not be found</h1>
        <p lang="hi" className="mt-1 text-lg text-ink/70">
          यह पेज या केस नहीं मिला
        </p>
        <p className="mt-3 text-muted-foreground">Check the CNR number, or go back and ask about your case by voice.</p>
        <Link href="/" className="mt-6 inline-flex h-11 items-center rounded-full bg-stamp px-5 font-semibold text-white">
          Ask about my case
        </Link>
      </div>
    </main>
  );
}
