"use client";

import { useEffect } from "react";
import { BrandMark } from "@/components/app/brand";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="max-w-md text-center">
        <BrandMark className="mx-auto size-12" />
        <h1 className="mt-4 text-2xl font-semibold">Something went wrong on this page</h1>
        <p lang="hi" className="mt-1 text-lg text-ink/70">
          कुछ गड़बड़ हो गई
        </p>
        <p className="mt-3 text-muted-foreground">Try again. If it keeps happening, quote this reference to the team.</p>
        {error.digest && <p className="tnum mt-2 text-sm text-muted-foreground">Ref {error.digest}</p>}
        <button type="button" onClick={reset} className="mt-6 inline-flex h-11 items-center rounded-full bg-stamp px-5 font-semibold text-white">
          Try again
        </button>
      </div>
    </main>
  );
}
