"use client";

import { useEffect } from "react";
import { RotateCcw } from "lucide-react";
import { BrandMark } from "@/components/app/brand";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="grid min-h-[75dvh] flex-1 place-items-center px-4 py-16">
      <div className="max-w-md text-center">
        <BrandMark className="mx-auto size-12" />
        <h1 className="mt-6 text-2xl font-semibold text-balance">Something went wrong on this page</h1>
        <p lang="hi" className="mt-1 text-lg text-ink/70">
          कुछ गड़बड़ हो गई
        </p>
        <p className="mt-3 text-muted-foreground">Try again. If it keeps happening, quote this reference to the team.</p>
        {error.digest && <p className="tnum mt-2 text-sm text-muted-foreground">Ref {error.digest}</p>}
        <Button onClick={reset} className="mt-6 h-11 rounded-full px-5">
          <RotateCcw aria-hidden /> Try again
        </Button>
      </div>
    </div>
  );
}
