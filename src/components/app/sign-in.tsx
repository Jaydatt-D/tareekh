"use client";

// Signing in with an ID and a name. An ID nobody has asks once before making
// the account, so a mistyped ID never opens an empty one.

import { useEffect, useRef, useState } from "react";
import { Loader2, LogIn, UserPlus } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { ACCOUNT_WORDS } from "@/core/i18n/account-words";
import { LANGS } from "@/core/i18n/languages";
import { phrases } from "@/core/i18n/phrases";
import { ui } from "@/core/i18n/ui";
import { BrandMark } from "@/components/app/brand";
import { forgetKeptPages } from "@/components/app/me";
import { JudgeLogins } from "@/components/app/judge-logins";

type State = { kind: "idle" | "busy" | "ask_create" } | { kind: "error"; message: string };

export function SignIn({ lang: given, demo }: { lang?: Lang; demo?: { id: string; name: string } }) {
  const [lang, setLang] = useState<Lang>(given ?? "hi");
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const idRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (given) return;
    // The language picked before, on this phone.
    const saved = localStorage.getItem("tareekh.lang");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved && saved in LANGS) setLang(saved as Lang);
  }, [given]);
  const w = ACCOUNT_WORDS[lang];

  const send = async (create: boolean) => {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/.test(id.trim())) return setState({ kind: "error", message: w.badId });
    if (!name.trim()) return setState({ kind: "error", message: w.badName });
    setState({ kind: "busy" });
    const res = await fetch("/api/v1/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: id.trim(), name: name.trim(), create }),
    }).catch(() => null);
    if (!res) return setState({ kind: "error", message: ui(lang).offline });
    if (res.ok) {
      // A full load: nothing of whoever used this screen before stays in memory, or kept for offline.
      await forgetKeptPages();
      window.location.assign(window.location.href);
      return;
    }
    const body = (await res.json().catch(() => ({}))) as { problem?: string };
    if (body.problem === "not_found") return setState({ kind: "ask_create" });
    if (body.problem === "mismatch") return setState({ kind: "error", message: w.mismatch });
    if (body.problem === "bad_id") return setState({ kind: "error", message: w.badId });
    if (body.problem === "bad_name") return setState({ kind: "error", message: w.badName });
    setState({ kind: "error", message: res.status === 429 ? phrases(lang).rateLimited : phrases(lang).error });
  };

  const field = "flex h-12 items-center rounded-lg border border-input bg-card px-4 focus-within:border-stamp focus-within:ring-3 focus-within:ring-stamp/15";
  const busy = state.kind === "busy";

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12" lang={lang}>
      <div className="page-rise rounded-2xl border bg-sheet p-6 shadow-soft sm:p-8">
        <BrandMark className="size-10" />
        <h1 className="display mt-4 text-[2rem] leading-tight text-ink">{w.title}</h1>
        <p className="mt-2 text-[0.95rem] text-ink2">{w.intro}</p>
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send(false);
          }}
        >
          <div>
            <label htmlFor="account-id" className="mb-1.5 block text-sm font-medium text-ink/80">
              {w.idLabel}
            </label>
            <div className={field}>
              <input
                ref={idRef}
                id="account-id"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={id}
                onChange={(e) => {
                  setId(e.target.value.replace(/\s/g, "").slice(0, 32));
                  if (state.kind !== "busy") setState({ kind: "idle" });
                }}
                className="h-full min-w-0 flex-1 bg-transparent font-mono text-base outline-none focus-visible:outline-none"
                aria-describedby="account-id-hint"
                disabled={busy || state.kind === "ask_create"}
                required
              />
            </div>
            <p id="account-id-hint" className="mt-1 text-xs text-muted-foreground">
              {w.idHint}
            </p>
          </div>
          <div>
            <label htmlFor="account-name" className="mb-1.5 block text-sm font-medium text-ink/80">
              {w.nameLabel}
            </label>
            <div className={field}>
              <input
                id="account-name"
                name="name"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value.slice(0, 60));
                  if (state.kind === "error") setState({ kind: "idle" });
                }}
                className="h-full min-w-0 flex-1 bg-transparent text-base outline-none focus-visible:outline-none"
                disabled={busy}
                required
              />
            </div>
          </div>

          {state.kind === "error" && (
            <p className="enter rounded-xl bg-tareekh/10 px-3 py-2 text-sm text-tareekh" role="alert">
              {state.message}
            </p>
          )}

          {state.kind === "ask_create" ? (
            <div className="enter space-y-3 rounded-xl border bg-card p-4" role="status">
              <p className="text-[0.95rem] text-ink">{w.notFound(id.trim().toLowerCase())}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void send(true)} className="press inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90">
                  <UserPlus className="size-4" aria-hidden /> {w.create}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setState({ kind: "idle" });
                    requestAnimationFrame(() => idRef.current?.focus());
                  }}
                  className="press inline-flex h-11 items-center justify-center rounded-lg border px-4 font-medium text-ink hover:bg-ink/5"
                >
                  {w.changeId}
                </button>
              </div>
            </div>
          ) : (
            <button type="submit" disabled={busy} className="press inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-base font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <LogIn className="size-4" aria-hidden />} {w.go}
            </button>
          )}
        </form>
        {demo && (
          <JudgeLogins
            rows={[
              { label: w.idLabel, value: demo.id },
              { label: w.nameLabel, value: demo.name },
            ]}
            onFill={() => {
              setId(demo.id);
              setName(demo.name);
              setState({ kind: "idle" });
            }}
          />
        )}
      </div>
    </div>
  );
}
