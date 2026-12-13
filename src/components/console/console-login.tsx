"use client";

// The console's sign-in (frame C00): a forest panel with the Saathi line and
// two live counts on the left, the password form on the right.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, LockKeyhole, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { AuthAside } from "@/components/app/auth-aside";
import { JudgeLogins } from "@/components/app/judge-logins";

export function ConsoleLogin({ today, waiting, judgePassword }: { today?: number; waiting?: number; judgePassword?: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/v1/console/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) }).catch(() => null);
    setBusy(false);
    if (res?.ok) router.refresh();
    else setError(res?.status === 429 ? "Too many attempts. Wait a minute and try again." : "That password didn't work. Try again in a moment.");
  };

  return (
    <div className="grid min-h-dvh bg-paper lg:grid-cols-[43%_1fr]" lang="en">
      <AuthAside
        sub="Operator console"
        line="Saathi · for legal-aid offices"
        stats={[
          ...(today !== undefined ? [{ value: today, label: "conversations today" }] : []),
          ...(waiting !== undefined ? [{ value: waiting, label: "waiting for a person" }] : []),
        ]}
      />

      <main className="grid place-items-center px-4 py-10 sm:px-8">
        <form onSubmit={submit} className="enter w-full max-w-[21rem]">
          <p className="label text-[0.625rem] text-ink2">Console · sign in</p>
          <h1 className="display mt-3 text-[2.75rem] leading-none text-ink">Operator sign in</h1>
          <p className="mt-3 text-[0.9375rem] text-ink2">For the people who run Tareekh at a legal-aid office. The voice app needs no sign-in.</p>
          <label htmlFor="pw" className="label mt-6 block text-[0.625rem] text-ink2">
            Console password
          </label>
          <span className="relative mt-2 block">
            <LockKeyhole className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink2" aria-hidden />
            <input
              id="pw"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              autoComplete="current-password"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "pw-error" : undefined}
              className={cn(
                "h-11 w-full rounded-xl border bg-sheet pr-3 pl-10 text-[0.9375rem] text-ink transition-colors duration-220 focus-visible:ring-2 focus-visible:ring-forest/20 focus-visible:outline-none",
                error ? "border-verm" : "border-rule focus-visible:border-forest",
              )}
            />
          </span>
          <button type="submit" disabled={busy || !password} className="press mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-forest text-[0.9375rem] font-semibold text-on-forest hover:bg-forest/90 disabled:opacity-60">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowRight className="size-4" aria-hidden />}
            {busy ? "Signing in…" : "Sign in"}
          </button>
          {error && (
            <p id="pw-error" className="enter mt-3 flex items-center gap-2 rounded-lg bg-verm-soft px-3 py-2 text-[0.8125rem] text-verm" role="alert">
              <TriangleAlert className="size-4 shrink-0" aria-hidden />
              {error}
            </p>
          )}
          {judgePassword && <JudgeLogins rows={[{ label: "Console password", value: judgePassword }]} onFill={() => setPassword(judgePassword)} />}
          <div className="mt-5 flex flex-col items-start gap-2.5">
            <Link href="/lawyer" className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-forest hover:underline">
              A lawyer? Sign in here <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link href="/" className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-ink2 hover:text-ink hover:underline">
              Open the voice app instead <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </form>
      </main>
    </div>
  );
}
