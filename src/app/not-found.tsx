import Link from "next/link";
import { FolderOpen, Mic } from "lucide-react";
import { BrandMark } from "@/components/app/brand";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-[75dvh] flex-1 place-items-center px-4 py-16">
      <div className="max-w-md text-center">
        <BrandMark className="mx-auto size-12" />
        <p className="tnum mt-6 text-sm font-semibold text-stamp">404</p>
        <h1 className="mt-1 text-2xl font-semibold text-balance">This page or case could not be found</h1>
        <p lang="hi" className="mt-1 text-lg text-ink/70">
          यह पेज या केस नहीं मिला
        </p>
        <p className="mt-3 text-muted-foreground">Check the CNR number, or go back and ask about your case by voice.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button asChild className="h-11 rounded-full px-5">
            <Link href="/">
              <Mic aria-hidden /> Ask about my case
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-full px-5">
            <Link href="/cases">
              <FolderOpen aria-hidden /> My cases
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
