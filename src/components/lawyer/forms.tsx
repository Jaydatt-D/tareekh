"use client";

// The lawyer console's forms and buttons: each calls the lawyer API and
// refreshes the page.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { STAGE_CODES } from "@/core/domain/types";
import { stageText } from "@/core/lexicon/stages";
import { Brand } from "@/components/app/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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

const field = "mt-1.5 h-11 rounded-xl";
const select = "mt-1.5 h-11 w-full rounded-xl border bg-card px-3 text-[0.9375rem]";
const STAGES = STAGE_CODES.map((s) => ({ value: s, label: stageText(s, "en").name }));

export function LawyerLogin() {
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
    else setError(res?.status === 429 ? "Too many attempts. Wait a minute and try again." : "Wrong enrolment number or password.");
  };
  return (
    <div className="grid min-h-dvh place-items-center bg-paper px-4" lang="en">
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <Brand href="/" sub="For lawyers" />
        </div>
        <form onSubmit={submit} className="mt-6 rounded-2xl border bg-sheet p-6 sm:p-7">
          <span className="grid size-10 place-items-center rounded-xl bg-forest-soft text-forest">
            <LockKeyhole className="size-5" aria-hidden />
          </span>
          <h1 className="display mt-4 text-[2.25rem] leading-none text-ink">Lawyer sign in</h1>
          <p className="mt-1 text-sm text-muted-foreground">Follow your clients&apos; cases. They choose you from their case page.</p>
          <Label htmlFor="enrolment" className="mt-5">
            Enrolment number
          </Label>
          <Input id="enrolment" value={enrolment} onChange={(e) => setEnrolment(e.target.value)} autoFocus autoComplete="username" placeholder="D/1234/2015" className={field} />
          <Label htmlFor="pw" className="mt-4">
            Password
          </Label>
          <Input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className={field} aria-invalid={Boolean(error)} />
          {error && (
            <p className="mt-2 text-sm text-tareekh" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy || !enrolment || !password} className="mt-4 h-11 w-full rounded-xl">
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            {busy ? "Signing in…" : "Sign in"}
          </Button>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            New here?{" "}
            <a href="/lawyer-join" className="font-medium text-ink underline underline-offset-4">
              Set your password with your code
            </a>
          </p>
        </form>
      </div>
    </div>
  );
}

export function JoinForm() {
  const router = useRouter();
  const { busy, error, call } = useCall();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await call("/api/v1/lawyer/join", { code, password }, "Password set")) router.push("/lawyer");
  };
  return (
    <form onSubmit={submit} className="mt-6 rounded-2xl border bg-sheet p-6 sm:p-7">
      <h1 className="display text-[2.25rem] leading-none text-ink">Set your password</h1>
      <p className="mt-1 text-sm text-muted-foreground">Use the one-time code the Tareekh team gave you.</p>
      <Label htmlFor="code" className="mt-5">
        Code
      </Label>
      <Input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoFocus autoComplete="one-time-code" className={`${field} tnum tracking-widest`} />
      <Label htmlFor="pw" className="mt-4">
        New password (at least 10 characters)
      </Label>
      <Input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" className={field} />
      {error && (
        <p className="mt-2 text-sm text-tareekh" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy || code.length < 4 || password.length < 10} className="mt-4 h-11 w-full rounded-xl">
        {busy && <Loader2 className="animate-spin" aria-hidden />} Set password and sign in
      </Button>
    </form>
  );
}

export function SignOut() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await fetch("/api/v1/lawyer/session", { method: "DELETE" }).catch(() => null);
        router.refresh();
      }}
      className="press h-10 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink"
    >
      Sign out
    </button>
  );
}

export function AddClientForm() {
  const { busy, error, call } = useCall();
  const [code, setCode] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await call("/api/v1/lawyer/clients", { code }, "Client added")) setCode("");
      }}
      className="flex flex-wrap items-end gap-3 px-5 py-4"
    >
      <div className="min-w-48 flex-1">
        <Label htmlFor="client-code">Code from your client</Label>
        <Input id="client-code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6 digits" className={`${field} tnum tracking-widest`} />
      </div>
      <Button type="submit" disabled={busy || code.length !== 6} className="h-11 rounded-xl">
        {busy && <Loader2 className="animate-spin" aria-hidden />} Add client
      </Button>
      <p className="w-full text-sm text-muted-foreground">Your client opens their case in Tareekh, goes to “Your lawyer” and taps “Give my lawyer a code”. The code is their consent.</p>
      {error && (
        <p className="w-full text-sm text-tareekh" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function ProposeForm({ linkId, today }: { linkId: number; today: string }) {
  const { busy, error, call } = useCall();
  const [happenedOn, setHappenedOn] = useState(today);
  const [stage, setStage] = useState("");
  const [nextDate, setNextDate] = useState("");
  const [nextStage, setNextStage] = useState("");
  const [note, setNote] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = { action: "propose", happenedOn, ...(stage ? { stage } : {}), ...(nextDate ? { nextDate } : {}), ...(nextStage ? { nextStage } : {}), ...(note.trim() ? { note: note.trim() } : {}) };
    if (await call(`/api/v1/lawyer/clients/${linkId}`, body, "Sent to your client to accept")) {
      setStage("");
      setNextDate("");
      setNextStage("");
      setNote("");
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-4 px-5 py-4 sm:grid-cols-2">
      <div>
        <Label htmlFor="happened">Hearing day</Label>
        <Input id="happened" type="date" max={today} value={happenedOn} onChange={(e) => setHappenedOn(e.target.value)} className={field} />
      </div>
      <div>
        <Label htmlFor="stage">What happened</Label>
        <select id="stage" value={stage} onChange={(e) => setStage(e.target.value)} className={select}>
          <option value="">—</option>
          {STAGES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="next">Next date</Label>
        <Input id="next" type="date" min={happenedOn} value={nextDate} onChange={(e) => setNextDate(e.target.value)} className={field} />
      </div>
      <div>
        <Label htmlFor="next-stage">Next date is for</Label>
        <select id="next-stage" value={nextStage} onChange={(e) => setNextStage(e.target.value)} className={select}>
          <option value="">—</option>
          {STAGES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="note">Note for your client</Label>
        <Input id="note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Witness examined; bring the sale deed next time." className={field} />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={busy} className="h-11 rounded-xl">
          {busy && <Loader2 className="animate-spin" aria-hidden />} Send for approval
        </Button>
        <span className="text-sm text-muted-foreground">Nothing changes until your client accepts it.</span>
      </div>
      {error && (
        <p className="text-sm text-tareekh sm:col-span-2" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function MessageForm({ clients, linkId, today }: { clients?: { id: number; label: string }[]; linkId?: number; today: string }) {
  const { busy, error, call } = useCall();
  const [to, setTo] = useState<number | "">(linkId ?? "");
  const [kind, setKind] = useState<"reminder" | "note">("reminder");
  const [text, setText] = useState("");
  const [sendOn, setSendOn] = useState(today);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!to) return;
    if (await call(`/api/v1/lawyer/clients/${to}`, { action: "message", kind, text, sendOn }, kind === "reminder" ? "Reminder set" : "Note sent")) setText("");
  };
  return (
    <form onSubmit={submit} className="grid gap-4 px-5 py-4 sm:grid-cols-2">
      {clients && (
        <div className="sm:col-span-2">
          <Label htmlFor="to">Client</Label>
          <select id="to" value={to} onChange={(e) => setTo(e.target.value ? Number(e.target.value) : "")} className={select}>
            <option value="">Choose a client…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="sm:col-span-2">
        <Label htmlFor="text">Message</Label>
        <Input id="text" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="Your hearing is on Monday; bring your Aadhaar card." className={field} />
      </div>
      <div>
        <Label htmlFor="kind">Type</Label>
        <select id="kind" value={kind} onChange={(e) => setKind(e.target.value as "reminder" | "note")} className={select}>
          <option value="reminder">Reminder</option>
          <option value="note">Note</option>
        </select>
      </div>
      <div>
        <Label htmlFor="send-on">Show on</Label>
        <Input id="send-on" type="date" min={today} value={sendOn} onChange={(e) => setSendOn(e.target.value)} className={field} />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={busy || !to || !text.trim()} className="h-11 rounded-xl">
          {busy && <Loader2 className="animate-spin" aria-hidden />} Send
        </Button>
        <span className="text-sm text-muted-foreground">Shown on your client&apos;s case page in Tareekh.</span>
      </div>
      {error && (
        <p className="text-sm text-tareekh sm:col-span-2" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function QueueActions({ id, mine, taken }: { id: number; mine: boolean; taken: boolean }) {
  const { busy, call } = useCall();
  const [cnr, setCnr] = useState("");
  if (taken && !mine) return null;
  if (!mine)
    return (
      <Button type="button" disabled={busy} onClick={() => call(`/api/v1/lawyer/queue/${id}`, { action: "take" }, "Taken: it's yours now")} className="h-10 rounded-xl">
        I&apos;ll help
      </Button>
    );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input value={cnr} onChange={(e) => setCnr(e.target.value.toUpperCase())} placeholder="CNR found (optional)" className="tnum h-10 w-52 rounded-xl" />
      <Button type="button" disabled={busy} onClick={() => call(`/api/v1/lawyer/queue/${id}`, { action: "resolve", ...(cnr.trim() ? { cnr: cnr.trim() } : {}) }, "Marked done")} className="h-10 rounded-xl">
        Done
      </Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => call(`/api/v1/lawyer/queue/${id}`, { action: "release" }, "Given back to the queue")} className="h-10 rounded-xl">
        Give back
      </Button>
    </div>
  );
}

export function NewLawyerForm() {
  const { busy, error, call } = useCall();
  const [name, setName] = useState("");
  const [enrolment, setEnrolment] = useState("");
  const [code, setCode] = useState<string | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const b = (await call("/api/v1/console/lawyers", { name, enrolment }, "Lawyer added")) as { invite?: { code: string } } | null;
        if (b?.invite) {
          setCode(b.invite.code);
          setName("");
          setEnrolment("");
        }
      }}
      className="grid gap-4 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
    >
      <div>
        <Label htmlFor="lname">Name</Label>
        <Input id="lname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Adv. …" className={field} />
      </div>
      <div>
        <Label htmlFor="lenr">Enrolment number</Label>
        <Input id="lenr" value={enrolment} onChange={(e) => setEnrolment(e.target.value)} placeholder="D/1234/2015" className={field} />
      </div>
      <Button type="submit" disabled={busy || name.length < 2 || enrolment.length < 3} className="h-11 rounded-xl">
        Add lawyer
      </Button>
      {code && <InviteCode code={code} />}
      {error && (
        <p className="text-sm text-tareekh sm:col-span-3" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function InviteCode({ code }: { code: string }) {
  return (
    <div className="rounded-xl bg-muted p-4 sm:col-span-3" aria-live="polite">
      <p className="text-sm text-muted-foreground">One-time code (48 hours). Give it to the lawyer; they set their password at /lawyer-join. It is shown only now.</p>
      <p className="tnum mt-1 text-2xl font-semibold tracking-[0.2em]">{code}</p>
    </div>
  );
}

export function InviteButton({ id }: { id: string }) {
  const { busy, call } = useCall();
  const [code, setCode] = useState<string | null>(null);
  if (code) return <InviteCode code={code} />;
  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy}
      onClick={async () => {
        const b = (await call(`/api/v1/console/lawyers/${id}`, {})) as { invite?: { code: string } } | null;
        if (b?.invite) setCode(b.invite.code);
      }}
      className="h-10 rounded-xl"
    >
      New sign-in code
    </Button>
  );
}
