"use client";

// The lawyer console's forms and buttons: each calls the lawyer API and
// refreshes the page.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BellRing, Copy, HeartHandshake, IdCard, KeyRound, Check, Link2, Loader2, LockKeyhole, LogOut, Plus, Send, TriangleAlert, Users, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { STAGE_CODES } from "@/core/domain/types";
import { stageText } from "@/core/lexicon/stages";
import { AuthAside } from "@/components/app/auth-aside";
import { speak } from "@/components/app/voice-io";
import { LANGS, isLang } from "@/core/i18n/languages";
import { NOTE_TEMPLATES, NOTE_TEXT } from "@/core/i18n/ux-words";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { JudgeLogins } from "@/components/app/judge-logins";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

function useCall() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const call = async (url: string, body: unknown, done?: string, method = "POST"): Promise<unknown> => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const message = json?.error?.message ?? (res.status === 429 ? "Too many attempts. Wait a minute." : `Request failed (${res.status})`);
        setError(message);
        toast.error(message);
        return null;
      }
      if (done) toast.success(done);
      router.refresh();
      return json;
    } catch {
      setError("Network error");
      toast.error("Network error");
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, call };
}

const field = "mt-2 h-10 w-full rounded-lg border border-rule bg-paper px-3 text-[0.9375rem] text-ink transition-colors duration-220 focus-visible:border-forest focus-visible:ring-2 focus-visible:ring-forest/20 focus-visible:outline-none";
const select = field;
const lbl = "block text-[0.8125rem] font-semibold text-ink";
const STAGES = STAGE_CODES.map((s) => ({ value: s, label: stageText(s, "en").name }));

const authInput = (bad: boolean) =>
  cn(
    "h-11 w-full rounded-xl border bg-sheet pr-3 pl-10 text-[0.9375rem] text-ink transition-colors duration-220 focus-visible:ring-2 focus-visible:ring-forest/20 focus-visible:outline-none",
    bad ? "border-verm" : "border-rule focus-visible:border-forest",
  );

function AuthField({ id, label, icon: Icon, ...rest }: { id: string; label: string; icon: typeof LockKeyhole } & React.InputHTMLAttributes<HTMLInputElement> & { bad?: boolean }) {
  const { bad, ...input } = rest;
  return (
    <div className="mt-5">
      <label htmlFor={id} className="label block text-[0.625rem] text-ink2">
        {label}
      </label>
      <span className="relative mt-2 block">
        <Icon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink2" aria-hidden />
        <input id={id} aria-invalid={bad || undefined} className={authInput(Boolean(bad))} {...input} />
      </span>
    </div>
  );
}

function AuthError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} className="enter mt-3 flex items-center gap-2 rounded-lg bg-verm-soft px-3 py-2 text-[0.8125rem] text-verm" role="alert">
      <TriangleAlert className="size-4 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

const authButton = "press mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-forest text-[0.9375rem] font-semibold text-on-forest hover:bg-forest/90 disabled:opacity-60";

/** The lawyer sign-in and first-time pages (frames L00, L00b): the forest panel, then the form. */
export function LawyerAuthPage({ stats, children }: { stats?: { clients: number; waiting: number }; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-paper lg:grid-cols-[43%_1fr]" lang="en">
      <AuthAside
        sub="For lawyers"
        line="Tareekh for lawyers · Pune pilot"
        stats={
          stats
            ? [
                { value: stats.clients, label: "clients sharing a case" },
                { value: stats.waiting, label: "updates waiting" },
              ]
            : undefined
        }
      />
      <main className="grid place-items-center px-4 py-10 sm:px-8">{children}</main>
    </div>
  );
}

export function LawyerLogin({ demo }: { demo?: { enrolment: string; password: string } }) {
  const router = useRouter();
  const [enrolment, setEnrolment] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/v1/lawyer/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ enrolment, password }) }).catch(() => null);
    setBusy(false);
    if (res?.ok) router.refresh();
    else setError(res?.status === 429 ? "Too many attempts. Wait a minute and try again." : "That enrolment number and password don't match. Try again.");
  };
  return (
    <form onSubmit={submit} className="enter w-full max-w-[25rem]">
      <p className="label text-[0.625rem] text-ink2">For lawyers · sign in</p>
      <h1 className="display mt-3 text-[2.75rem] leading-none text-ink">Lawyer sign in</h1>
      <p className="mt-3 text-[0.9375rem] text-ink2">Follow your clients&apos; cases. A client chooses you from their case page, and accepts every update you send.</p>
      <AuthField id="enrolment" label="Enrolment number" icon={IdCard} value={enrolment} onChange={(e) => setEnrolment(e.target.value)} autoFocus autoComplete="username" placeholder="D/1234/2015" />
      <AuthField id="pw" label="Password" icon={LockKeyhole} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" bad={Boolean(error)} aria-describedby={error ? "login-error" : undefined} />
      <button type="submit" disabled={busy || !enrolment || !password} className={authButton}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowRight className="size-4" aria-hidden />}
        {busy ? "Signing in…" : "Sign in"}
      </button>
      {error && <AuthError id="login-error">{error}</AuthError>}
      {demo && (
        <JudgeLogins
          rows={[
            { label: "Enrolment number", value: demo.enrolment },
            { label: "Password", value: demo.password },
          ]}
          onFill={() => {
            setEnrolment(demo.enrolment);
            setPassword(demo.password);
          }}
        />
      )}
      <div className="mt-5 flex flex-col items-start gap-2.5">
        <a href="/lawyer-join" className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-forest hover:underline">
          First time? Set your password with a code <ArrowRight className="size-3.5" aria-hidden />
        </a>
        <a href="/console" className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-ink2 hover:text-ink hover:underline">
          Run Tareekh at a legal-aid office? Operator sign in <ArrowRight className="size-3.5" aria-hidden />
        </a>
      </div>
    </form>
  );
}

export function JoinForm() {
  const router = useRouter();
  const { busy, error, call } = useCall();
  // A link from the console carries the code after "#" (never sent to a server): fill it in.
  const [code, setCode] = useState(() => {
    if (typeof window === "undefined") return "";
    return /(?:^#|&)code=([A-Za-z0-9-]{4,12})/.exec(window.location.hash)?.[1]?.toUpperCase() ?? "";
  });
  const [password, setPassword] = useState("");
  const plain = code.replace(/[^A-Z0-9]/g, "");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await call("/api/v1/lawyer/join", { code: plain, password }, "Password set")) router.push("/lawyer");
  };
  return (
    <form onSubmit={submit} className="enter w-full max-w-[25rem]">
      <p className="label text-[0.625rem] text-ink2">For lawyers · first time</p>
      <h1 className="display mt-3 text-[2.75rem] leading-none text-ink">Set your password</h1>
      <p className="mt-3 text-[0.9375rem] text-ink2">Use the one-time code the Tareekh team gave you. It works once.</p>
      <AuthField id="code" label="One-time code" icon={KeyRound} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoFocus={!code} autoComplete="one-time-code" className={cn(authInput(false), "tnum tracking-widest")} />
      <AuthField id="pw" label="New password (at least 10 characters)" icon={LockKeyhole} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" bad={Boolean(error)} aria-describedby={error ? "join-error" : undefined} />
      <button type="submit" disabled={busy || plain.length < 4 || password.length < 10} className={authButton}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowRight className="size-4" aria-hidden />}
        Set password
      </button>
      {error && <AuthError id="join-error">{error}</AuthError>}
      <a href="/lawyer" className="mt-5 inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-forest hover:underline">
        Already have a password? Sign in <ArrowRight className="size-3.5" aria-hidden />
      </a>
    </form>
  );
}

export function SignOut({ icon = false }: { icon?: boolean }) {
  const out = async () => {
    await fetch("/api/v1/lawyer/session", { method: "DELETE" }).catch(() => null);
    // A full reload, so the server layout shows the sign-in page again.
    window.location.reload();
  };
  if (icon)
    return (
      <button type="button" onClick={out} aria-label="Sign out" title="Sign out" className="press grid size-8 shrink-0 place-items-center rounded-lg text-ink2 hover:bg-ink/5 hover:text-ink">
        <LogOut className="size-4" aria-hidden />
      </button>
    );
  return (
    <button type="button" onClick={out} className="press h-10 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink">
      Sign out
    </button>
  );
}

/** Six boxes for the client's code (frame L02); one real input sits over them, so paste and autofill work. */
export function AddClientForm() {
  const { busy, error, call } = useCall();
  const [code, setCode] = useState("");
  const [focus, setFocus] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await call("/api/v1/lawyer/clients", { code }, "Client added")) setCode("");
      }}
    >
      <label htmlFor="client-code" className="sr-only">
        Code from your client
      </label>
      <div className="relative">
        <div className="grid grid-cols-6 gap-2" aria-hidden>
          {Array.from({ length: 6 }, (_, i) => {
            const here = focus && (i === code.length || (code.length === 6 && i === 5));
            return (
              <span
                key={i}
                className={cn(
                  "tnum grid h-13 place-items-center rounded-xl border text-[1.375rem] font-medium transition-colors duration-150",
                  here ? "border-forest ring-2 ring-forest/20" : code[i] ? "border-rule bg-sheet" : "border-rule bg-ledger/40",
                )}
              >
                {code[i] ?? (here ? <span className="h-6 w-px animate-pulse bg-ink" /> : "")}
              </span>
            );
          })}
        </div>
        <input
          id="client-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          aria-invalid={Boolean(error) || undefined}
          className="absolute inset-0 w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0 outline-none"
        />
      </div>
      <button type="submit" disabled={busy || code.length !== 6} className="press mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-forest text-[0.9375rem] font-semibold text-on-forest hover:bg-forest/90 disabled:opacity-45">
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />} Add client
      </button>
      {error && (
        <p className="enter mt-3 flex items-center gap-2 rounded-lg bg-verm-soft px-3 py-2 text-[0.8125rem] text-verm" role="alert">
          <TriangleAlert className="size-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </form>
  );
}

const QUICK_STAGES = ["evidence", "arguments", "orders", "judgment"] as const;

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00+05:30`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Frame L03's "Send an update for approval": the hearing day, the next date, where the case is, and a line for the client. */
export function ProposeForm({ linkId, today, current }: { linkId: number; today: string; current?: string }) {
  const { busy, error, call } = useCall();
  const router = useRouter();
  const [happenedOn, setHappenedOn] = useState(today);
  const [stage, setStage] = useState("");
  const [nextDate, setNextDate] = useState("");
  const [note, setNote] = useState("");
  const quick = QUICK_STAGES.includes(stage as (typeof QUICK_STAGES)[number]) || !stage;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = { action: "propose", happenedOn, ...(stage ? { stage } : {}), ...(nextDate ? { nextDate } : {}), ...(note.trim() ? { note: note.trim() } : {}) };
    const sent = (await call(`/api/v1/lawyer/clients/${linkId}`, body)) as { request?: { id: number } } | null;
    if (sent) {
      const requestId = sent.request?.id;
      toast.success("Sent to your client to accept", {
        ...(requestId
          ? {
              action: {
                label: "Undo",
                onClick: async () => {
                  const res = await fetch(`/api/v1/lawyer/clients/${linkId}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "withdraw", requestId }) });
                  const json = await res.json().catch(() => null);
                  if (res.ok) toast("Taken back. Your client won't see it.");
                  else toast.error(json?.error?.message ?? "Could not take it back.");
                  router.refresh();
                },
              },
            }
          : {}),
      });
      setStage("");
      setNextDate("");
      setNote("");
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="happened" className={lbl}>
            Hearing day
          </label>
          <input id="happened" type="date" max={today} value={happenedOn} onChange={(e) => setHappenedOn(e.target.value)} className={field} />
        </div>
        <div>
          <label htmlFor="next" className={lbl}>
            Next hearing
          </label>
          <input id="next" type="date" min={happenedOn} value={nextDate} onChange={(e) => setNextDate(e.target.value)} className={field} />
        </div>
      </div>
      <fieldset>
        <legend className={lbl}>Stage</legend>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <div role="radiogroup" aria-label="Stage" className="inline-flex flex-wrap gap-0.5 rounded-lg bg-ledger p-0.5">
            {QUICK_STAGES.map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={stage === v}
                onClick={() => setStage(stage === v ? "" : v)}
                className={cn("press h-8 rounded-md px-2.5 text-[0.8125rem] font-medium transition-colors duration-220", stage === v ? "bg-sheet text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]" : "text-ink2 hover:text-ink")}
              >
                {stageText(v, "en").name}
                {current === v && <span className="sr-only"> (now)</span>}
              </button>
            ))}
          </div>
          <label htmlFor="stage" className="sr-only">
            Another stage
          </label>
          <select id="stage" value={quick ? "" : stage} onChange={(e) => setStage(e.target.value)} className="h-9 rounded-lg border border-rule bg-paper px-2 text-[0.8125rem] text-ink2">
            <option value="">Other…</option>
            {STAGES.filter((s) => !QUICK_STAGES.includes(s.value as (typeof QUICK_STAGES)[number])).map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </fieldset>
      <div>
        <label htmlFor="note" className={lbl}>
          Note for your client
        </label>
        <input id="note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Witness examined; bring the sale deed next time." className={field} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="press inline-flex h-10 items-center gap-2 rounded-lg bg-forest px-4 text-[0.875rem] font-semibold text-on-forest hover:bg-forest/90 disabled:opacity-60">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} Send for approval
        </button>
        <span className="ml-auto font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">Expires in 7 days</span>
      </div>
      {error && (
        <p className="text-sm text-verm" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

// As MESSAGE_MAX in lawyer-service: long enough for a list of documents to bring.
const MESSAGE_MAX = 1000;
export type ReminderClient = { id: number; label: string; nextDate?: string; lang?: string };

/** Frame L05 "Preview the voice note": reads the message aloud the way their case page does, in their language. */
function previewVoice(text: string, lang?: string) {
  const code = lang && isLang(lang) ? lang : "en";
  void speak({ text, bcp47: LANGS[code].bcp47, lang: code });
}

/** A reminder or note for a client's case page (frames L03 and L05). */
export function MessageForm({ clients, linkId, today, nextDate, lang: linkLang, onCancelHref }: { clients?: ReminderClient[]; linkId?: number; today: string; nextDate?: string; lang?: string; onCancelHref?: string }) {
  const { busy, error, call } = useCall();
  const [to, setTo] = useState<number | "">(linkId ?? "");
  const [kind, setKind] = useState<"reminder" | "note">("reminder");
  const [text, setText] = useState("");
  const [sendOn, setSendOn] = useState(today);
  const [saved, setSaved] = useState(false);
  const chosen = clients?.find((c) => c.id === to);
  const next = nextDate ?? chosen?.nextDate;
  const code = linkLang ?? chosen?.lang;
  const lang = code && isLang(code) ? LANGS[code].english : undefined;
  const quick = [
    ...(next && addDays(next, -1) >= today ? [{ label: "Day before", day: addDays(next, -1) }] : []),
    ...(next && next >= today ? [{ label: "Morning of", day: next }] : []),
    { label: "In a week", day: addDays(today, 7) },
  ];
  const [missing, setMissing] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Always pressable: what is missing is said, and the cursor goes there.
    if (busy) return;
    if (!to) {
      setMissing("Choose a client first.");
      return document.getElementById("to")?.focus();
    }
    if (!text.trim()) {
      setMissing("Write the message first.");
      return document.getElementById("text")?.focus();
    }
    setMissing(null);
    if (await call(`/api/v1/lawyer/clients/${to}`, { action: "message", kind, text, sendOn }, kind === "reminder" ? "Reminder scheduled" : "Note saved")) {
      // A reminder's words stay, so the same one can go again (another day, another time).
      if (kind === "note") setText("");
      setSaved(true);
    }
  };
  useEffect(() => {
    if (!saved) return;
    const t = window.setTimeout(() => setSaved(false), 2500);
    return () => window.clearTimeout(t);
  }, [saved]);
  return (
    <form onSubmit={submit} className="space-y-4">
      <div role="radiogroup" aria-label="Type" className="inline-flex gap-0.5 rounded-lg bg-ledger p-0.5">
        {(["reminder", "note"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={cn("press h-8 rounded-md px-3 text-[0.8125rem] font-medium capitalize transition-colors duration-220", kind === k ? "bg-sheet text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]" : "text-ink2 hover:text-ink")}
          >
            {k}
          </button>
        ))}
      </div>
      {clients && (
        <div>
          <label htmlFor="to" className={lbl}>
            Client
          </label>
          <span className="relative block">
            <Users className="pointer-events-none absolute top-1/2 left-3 mt-1 size-4 -translate-y-1/2 text-ink2" aria-hidden />
            <select id="to" value={to} onChange={(e) => setTo(e.target.value ? Number(e.target.value) : "")} className={cn(select, "pl-9")}>
              <option value="">Choose a client…</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </span>
        </div>
      )}
      <div>
        <label htmlFor="send-on" className={lbl}>
          Show on
        </label>
        <input id="send-on" type="date" min={today} value={sendOn} onChange={(e) => setSendOn(e.target.value)} className={field} />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => setSendOn(q.day)}
              aria-pressed={sendOn === q.day}
              className={cn("press rounded-md px-2 py-1 font-mono text-[0.625rem] tracking-[0.05em] uppercase transition-colors duration-220", sendOn === q.day ? "bg-forest text-on-forest" : "bg-ledger text-ink2 hover:text-ink")}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="text" className={lbl}>
          Message
        </label>
        {/* Ready-made notes, in the client's own language: picked, then finished or edited. */}
        <div className="mb-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Start from a ready-made note">
          {NOTE_TEMPLATES.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setText(NOTE_TEXT[code && isLang(code) ? code : "en"][t.key]);
                if (t.key !== "docs") setKind("note");
                window.requestAnimationFrame(() => {
                  const el = document.getElementById("text") as HTMLTextAreaElement | null;
                  el?.focus();
                  el?.setSelectionRange(el.value.length, el.value.length);
                });
              }}
              className="press h-7 rounded-full border border-rule bg-paper px-2.5 text-[0.75rem] text-ink hover:border-forest/40"
            >
              {t.label}
            </button>
          ))}
        </div>
        <textarea
          id="text"
          rows={3}
          maxLength={MESSAGE_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Your hearing is on Monday; bring your Aadhaar card."
          className={cn(field, "h-auto resize-y py-2.5 leading-snug")}
        />
        <p className="tnum mt-1.5 font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">
          {text.length} / {MESSAGE_MAX}
          {lang ? ` · read aloud in ${lang} on their page` : ""}
        </p>
        <button
          type="button"
          disabled={!text.trim()}
          onClick={() => previewVoice(text, code)}
          className="press mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg border border-rule px-2.5 text-[0.8125rem] font-semibold text-ink hover:bg-ledger disabled:opacity-50"
        >
          <Volume2 className="size-4" aria-hidden /> Preview the voice note
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" aria-busy={busy} className="press inline-flex h-10 items-center gap-2 rounded-lg bg-forest px-4 text-[0.875rem] font-semibold text-on-forest hover:bg-forest/90">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
          {kind === "reminder" ? (sendOn > today ? "Schedule" : "Save reminder") : "Save note"}
        </button>
        {saved && (
          <span role="status" className="enter inline-flex items-center gap-1 text-[0.8125rem] font-medium text-forest">
            <Check className="size-3.5" aria-hidden /> Saved. You can send it again.
          </span>
        )}
        {missing && (
          <span role="alert" className="enter text-[0.8125rem] font-medium text-verm">
            {missing}
          </span>
        )}
        {onCancelHref && (
          <a href={onCancelHref} className="press inline-flex h-10 items-center rounded-lg border border-rule px-4 text-[0.875rem] font-semibold text-ink hover:bg-ledger/60">
            Cancel
          </a>
        )}
      </div>
      <p className="text-[0.8125rem] text-ink2">Shows on their case page in Tareekh on the day you choose.</p>
      {error && (
        <p className="text-sm text-verm" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function QueueActions({ id, mine, taken, reach }: { id: number; mine: boolean; taken: boolean; reach?: { phone?: string; telegram?: boolean } }) {
  const { busy, call } = useCall();
  const [cnr, setCnr] = useState("");
  const [note, setNote] = useState("");
  if (taken && !mine) return null;
  const small = "press inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-semibold disabled:opacity-60";
  if (!mine)
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.closest("li")?.setAttribute("hidden", "");
            toast("Passed. It stays in the queue for other lawyers.");
          }}
          className={cn(small, "border border-rule text-ink hover:bg-ledger")}
        >
          Pass
        </button>
        <button type="button" disabled={busy} onClick={() => call(`/api/v1/lawyer/queue/${id}`, { action: "take" }, "Taken: it's yours now")} className={cn(small, "bg-forest text-on-forest hover:bg-forest/90")}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <HeartHandshake className="size-4" aria-hidden />}
          Take this case
        </button>
      </div>
    );
  return (
    <div className="flex w-full flex-col gap-3">
      {reach?.phone && (
        <p className="text-[0.875rem] text-ink">
          Call them on{" "}
          <a href={`tel:${reach.phone}`} className="tnum font-semibold text-forest underline underline-offset-2">
            {reach.phone}
          </a>
        </p>
      )}
      {reach?.telegram && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (note.trim() && (await call(`/api/v1/lawyer/queue/${id}`, { action: "message", text: note.trim() }, "Sent to their Telegram"))) setNote("");
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <label htmlFor={`msg-${id}`} className="sr-only">
            Message to their Telegram
          </label>
          <input id={`msg-${id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="They asked on Telegram: write to them" className="h-8 min-w-0 flex-1 rounded-lg border border-rule bg-paper px-2.5 text-[0.8125rem] outline-none focus:border-forest focus:ring-2 focus:ring-forest/20" />
          <button type="submit" disabled={busy || !note.trim()} className={cn(small, "border border-forest text-forest hover:bg-forest-soft")}>
            Send
          </button>
        </form>
      )}
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={`cnr-${id}`} className="sr-only">
        CNR you found
      </label>
      <input id={`cnr-${id}`} value={cnr} onChange={(e) => setCnr(e.target.value.toUpperCase())} placeholder="CNR found (optional)" className="tnum h-8 w-48 rounded-lg border border-rule bg-paper px-2.5 font-mono text-[0.75rem] outline-none focus:border-forest focus:ring-2 focus:ring-forest/20" />
      <button type="button" disabled={busy} onClick={() => call(`/api/v1/lawyer/queue/${id}`, { action: "resolve", ...(cnr.trim() ? { cnr: cnr.trim() } : {}) }, "Marked done")} className={cn(small, "bg-forest text-on-forest hover:bg-forest/90")}>
        <Check className="size-4" aria-hidden /> Done
      </button>
      <button type="button" disabled={busy} onClick={() => call(`/api/v1/lawyer/queue/${id}`, { action: "release" }, "Given back to the queue")} className={cn(small, "border border-rule text-ink hover:bg-ledger")}>
        Give back
      </button>
    </div>
    </div>
  );
}

export function NewLawyerForm() {
  const { busy, error, call } = useCall();
  const [name, setName] = useState("");
  const [enrolment, setEnrolment] = useState("");
  const [phone, setPhone] = useState("");
  const [invite, setInvite] = useState<{ code: string; expiresAt: string; name: string } | null>(null);
  const cls = "mt-1.5 h-10 rounded-lg border-rule bg-sheet";
  return (
    <div className="space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const b = (await call("/api/v1/console/lawyers", { name, enrolment, ...(phone.trim() ? { phone: phone.trim() } : {}) }, "Lawyer added")) as { invite?: { code: string; expiresAt: string } } | null;
          if (b?.invite) {
            setInvite({ ...b.invite, name });
            setName("");
            setEnrolment("");
            setPhone("");
          }
        }}
        className="space-y-3.5"
      >
        <div>
          <Label htmlFor="lname">Name</Label>
          <Input id="lname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Adv. …" className={cls} />
        </div>
        <div>
          <Label htmlFor="lenr">Enrolment number</Label>
          <Input id="lenr" value={enrolment} onChange={(e) => setEnrolment(e.target.value)} placeholder="D/1234/2015" className={`${cls} font-mono`} />
        </div>
        <div>
          <Label htmlFor="lphone">
            Phone <span className="font-normal text-ink2">(optional)</span>
          </Label>
          <Input id="lphone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 …" className={`${cls} font-mono`} />
        </div>
        <Button type="submit" disabled={busy || name.length < 2 || enrolment.length < 3} className="press h-10 w-full rounded-lg bg-forest text-on-forest hover:bg-forest/90">
          {busy && <Loader2 className="animate-spin" aria-hidden />} Create one-time code
        </Button>
        <p className="text-center text-[0.75rem] text-ink2">They set their own password with it.</p>
        {error && (
          <p className="text-sm text-verm" role="alert">
            {error}
          </p>
        )}
      </form>
      {invite && <InviteCode code={invite.code} expiresAt={invite.expiresAt} who={invite.name} />}
    </div>
  );
}

const INVITE_MS = 48 * 3600_000;

/** "K7MP3QXA" → "K7MP-3QXA": two halves are easier to read out or type. */
export const groupCode = (code: string) => (code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code);

/** Copies `text`; true when it worked. Clipboard needs a secure page and permission, so it can fail. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** A copy button that says "Copied" with a tick for two seconds, right where it was pressed. */
function CopyButton({ text, label, done, icon: Icon, primary, onFail }: { text: string; label: string; done: string; icon: typeof Copy; primary?: boolean; onFail: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        if (await copyText(text)) {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } else onFail();
      }}
      className={cn(
        "press inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-semibold whitespace-nowrap transition-colors",
        primary ? "bg-paper text-ink hover:bg-paper/90" : "border border-paper/25 text-paper hover:bg-paper/10",
        copied && (primary ? "bg-marigold text-on-marigold hover:bg-marigold" : "border-marigold text-marigold"),
      )}
    >
      {copied ? <Check className="size-4" aria-hidden /> : <Icon className="size-4" aria-hidden />}
      <span aria-live="polite">{copied ? done : label}</span>
    </button>
  );
}

/**
 * The one-time code on a dark card: the code in two halves (press it to
 * copy), when it stops working, and ready-made things to send: the code, the
 * link with the code already filled in, or a whole message. Shown only once.
 */
export function InviteCode({ code, expiresAt, who, onDone }: { code: string; expiresAt: string; who?: string; onDone?: () => void }) {
  const [now] = useState(() => Date.now());
  const [manual, setManual] = useState(false);
  const [copied, setCopied] = useState(false);
  const left = Math.max(0, Date.parse(expiresAt) - now);
  const h = Math.floor(left / 3600_000);
  const m = Math.floor((left % 3600_000) / 60_000);
  const until = Number.isNaN(Date.parse(expiresAt))
    ? ""
    : new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(expiresAt));
  const shown = groupCode(code);
  // The code rides after "#", so it reaches the lawyer's browser but never a server log.
  const link = typeof window === "undefined" ? "/lawyer-join" : `${window.location.origin}/lawyer-join#code=${shown}`;
  const message = `${who ? `${who}, your` : "Your"} Tareekh sign-in code is ${shown}. Open ${link} and set your password. The code works once, until ${until || `${h} h from now`}.`;
  const failed = () => {
    setManual(true);
    toast.error("Couldn't copy here. Select the text below and copy it.");
  };
  return (
    <div className="enter rounded-2xl bg-ink p-5 text-left text-paper" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[0.6875rem] tracking-[0.08em] text-paper/70 uppercase">One-time code{who ? ` · ${who}` : ""}</p>
        <span className="rounded-md bg-marigold px-1.5 py-0.5 font-mono text-[0.625rem] tracking-[0.06em] text-on-marigold uppercase">Shown once</span>
      </div>
      <button
        type="button"
        onClick={async () => {
          if (await copyText(shown)) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } else failed();
        }}
        className="group mt-4 flex w-full items-center justify-center gap-3 rounded-xl bg-paper/[0.07] px-3 py-4 ring-1 ring-paper/15 transition-colors hover:bg-paper/[0.12] focus-visible:ring-2 focus-visible:ring-marigold focus-visible:outline-none"
        aria-label={`Code ${code.split("").join(" ")}. Press to copy.`}
      >
        {[code.slice(0, 4), code.slice(4)].filter(Boolean).map((half, i) => (
          <span key={i} className="flex gap-1.5" aria-hidden>
            {i > 0 && <span className="self-center px-0.5 font-mono text-xl text-paper/40">–</span>}
            {half.split("").map((c, j) => (
              <span key={j} className="grid h-12 w-10 place-items-center rounded-lg bg-paper/10 font-mono text-2xl font-semibold text-paper ring-1 ring-paper/15">
                {c}
              </span>
            ))}
          </span>
        ))}
      </button>
      <p className="mt-2 text-center text-[0.75rem] text-paper/60" aria-live="polite">
        {copied ? <span className="font-semibold text-marigold">Copied {shown}</span> : "Press the code to copy it"}
      </p>
      <div className="mt-4 flex items-baseline justify-between gap-3 text-[0.8125rem]">
        <span className="text-paper/75">{until ? `Works until ${until}` : "Works for 48 hours"}</span>
        <span className="tnum font-mono text-paper/60">
          {h} h {m} min left
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper/15" role="meter" aria-label="Time left on the code" aria-valuemin={0} aria-valuemax={48} aria-valuenow={h}>
        <span className="bar-grow-x block h-full rounded-full bg-marigold" style={{ width: `${(left / INVITE_MS) * 100}%` }} />
      </div>
      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        <CopyButton text={shown} label="Copy code" done="Copied" icon={Copy} primary onFail={failed} />
        <CopyButton text={link} label="Copy link" done="Link copied" icon={Link2} onFail={failed} />
        <CopyButton text={message} label="Copy message" done="Message copied" icon={Send} onFail={failed} />
      </div>
      <p className="mt-3 text-[0.75rem] text-paper/60">The link opens the sign-up page with the code already filled in. If the code is lost, make a new one; the old one stops working.</p>
      {manual && (
        <label className="mt-3 block">
          <span className="sr-only">Message to send</span>
          <textarea readOnly rows={3} value={message} onFocus={(e) => e.currentTarget.select()} className="w-full resize-none rounded-lg bg-paper/10 p-2.5 font-mono text-[0.75rem] text-paper ring-1 ring-paper/20 outline-none" />
        </label>
      )}
      {onDone && (
        <button type="button" onClick={onDone} className="press mt-4 h-10 w-full rounded-lg text-[0.8125rem] font-semibold text-paper/80 ring-1 ring-paper/20 hover:bg-paper/10 hover:text-paper">
          Done
        </button>
      )}
    </div>
  );
}

/**
 * "New sign-in code" in a lawyer's row: the code opens in a dialog, not
 * squeezed into the table cell. Closed by mistake? "Show code" opens it again
 * while the page is open.
 */
export function InviteButton({ id, name }: { id: string; name?: string }) {
  const { busy, call } = useCall();
  const [invite, setInvite] = useState<{ code: string; expiresAt: string } | null>(null);
  const [open, setOpen] = useState(false);
  const make = async () => {
    const b = (await call(`/api/v1/console/lawyers/${id}`, {})) as { invite?: { code: string; expiresAt: string } } | null;
    if (b?.invite) {
      setInvite(b.invite);
      setOpen(true);
    }
  };
  const small = "press inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-semibold text-forest hover:bg-forest-soft disabled:opacity-60";
  return (
    <>
      <span className="-ml-2.5 inline-flex flex-wrap gap-1">
        {invite && (
          <button type="button" onClick={() => setOpen(true)} className={small}>
            <KeyRound className="size-3.5" aria-hidden /> Show code
          </button>
        )}
        <button type="button" disabled={busy} onClick={make} className={small}>
          {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
          {invite ? "New code" : "New sign-in code"}
          {name && <span className="sr-only"> for {name}</span>}
        </button>
      </span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false} className="border-0 bg-transparent p-0 shadow-none sm:max-w-lg">
          <DialogTitle className="sr-only">Sign-in code{name ? ` for ${name}` : ""}</DialogTitle>
          <DialogDescription className="sr-only">A one-time code the lawyer uses to set their password. It is shown once.</DialogDescription>
          {invite && <InviteCode code={invite.code} expiresAt={invite.expiresAt} who={name} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Frame L04's "Remind": a short note on the client's case page asking them to answer the waiting update. */
export function RemindButton({ linkId, name }: { linkId: number; name: string }) {
  const { busy, call } = useCall();
  const [done, setDone] = useState(false);
  // "Reminded" for a moment, then "Remind" again. It can be pressed again at
  // any time, the same day too: only the moment it is sending waits.
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setDone(false), 4000);
    return () => window.clearTimeout(t);
  }, [done]);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setDone(false);
        const ok = await call(`/api/v1/lawyer/clients/${linkId}`, { action: "message", kind: "reminder", text: "Your lawyer sent an update about your case. Please open Tareekh and say yes or no to it." }, `Reminder sent to ${name}`);
        if (ok) setDone(true);
      }}
      className="press inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-semibold text-forest hover:bg-forest-soft disabled:opacity-60"
    >
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : done ? <Check className="size-4" aria-hidden /> : <BellRing className="size-4" aria-hidden />}
      {done ? "Reminded" : "Remind"}
      <span className="sr-only"> {name}</span>
    </button>
  );
}

/** Frames L03/L04 "Sent again": puts an expired or declined update in front of the client once more. */
export function SendAgainButton({ linkId, draft }: { linkId: number; draft: { happenedOn: string; stage?: string; nextDate?: string; nextStage?: string; note?: string } }) {
  const { busy, call } = useCall();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => call(`/api/v1/lawyer/clients/${linkId}`, { action: "propose", ...Object.fromEntries(Object.entries(draft).filter((e) => e[1])) }, "Sent again to your client")}
      className="press mt-1 inline-flex h-7 items-center gap-1 rounded-md px-2 text-[0.75rem] font-semibold text-forest hover:bg-forest-soft disabled:opacity-60"
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Send className="size-3.5" aria-hidden />} Send again
    </button>
  );
}
