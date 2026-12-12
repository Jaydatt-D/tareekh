"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole } from "lucide-react";
import { Brand } from "@/components/app/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ConsoleLogin() {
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
    else setError(res?.status === 429 ? "Too many attempts. Wait a minute and try again." : "That password is not correct.");
  };

  return (
    <div className="grid min-h-dvh place-items-center bg-paper px-4" lang="en">
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <Brand href="/" sub="Operator console" />
        </div>
        <form onSubmit={submit} className="mt-6 rounded-2xl border bg-sheet p-6 sm:p-7">
          <span className="grid size-10 place-items-center rounded-xl bg-stamp-soft text-stamp">
            <LockKeyhole className="size-5" aria-hidden />
          </span>
          <h1 className="display mt-4 text-[2.25rem] leading-none text-ink">Operator sign in</h1>
          <p className="mt-1 text-sm text-muted-foreground">For legal-aid volunteers and the team running Tareekh.</p>
          <Label htmlFor="pw" className="mt-5">
            Console password
          </Label>
          <Input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="current-password" className="mt-1.5 h-11 rounded-xl" aria-invalid={Boolean(error)} />
          {error && (
            <p className="mt-2 text-sm text-tareekh" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy || !password} className="mt-4 h-11 w-full rounded-xl">
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </div>
    </div>
  );
}
