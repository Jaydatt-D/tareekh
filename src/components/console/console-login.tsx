"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Brand } from "@/components/app/brand";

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
    <div className="grid min-h-dvh place-items-center bg-paper px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl border bg-white p-6">
        <Brand href="/" sub="Operator console" />
        <label htmlFor="pw" className="mt-6 block text-sm font-semibold">
          Console password
        </label>
        <input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus className="mt-1.5 h-11 w-full rounded-lg border px-3 outline-none focus:border-stamp" />
        {error && (
          <p className="mt-2 text-sm text-tareekh" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || !password} className="mt-4 h-11 w-full rounded-lg bg-stamp font-semibold text-white disabled:opacity-50">
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
